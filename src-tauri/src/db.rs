use rusqlite::{params, types::ValueRef, Connection, OptionalExtension, Result};
use serde_json::{json, Value};

pub fn init(db: &Connection) -> Result<()> {
    db.execute_batch(include_str!("../../schema.sql"))
}

// Return the same column names and JSON-encoded fields as the browser server.
fn rows(db: &Connection, sql: &str) -> Result<Vec<Value>> {
    let mut stmt = db.prepare_cached(sql)?;
    let names: Vec<_> = stmt.column_names().into_iter().map(str::to_owned).collect();
    let records = stmt.query_map([], |row| {
        let mut item = json!({});
        for (i, name) in names.iter().enumerate() {
            item[name] = match row.get_ref(i)? {
                ValueRef::Integer(n) => n.into(),
                ValueRef::Real(n) => n.into(),
                ValueRef::Text(_) => row.get::<_, String>(i)?.into(),
                _ => Value::Null,
            };
        }
        Ok(item)
    })?;
    records.collect()
}

fn history(db: &Connection) -> Result<Value> {
    Ok(json!({
        "summary": rows(db, "SELECT count(*) hands,sum(net) net,sum(net>0) wins,sum(net<0) losses,
            sum(round(net*coalesce(json_extract(r.rules,'$.wager'),0)*100)) cash_net
            FROM hands JOIN rounds r ON r.id=round_id")?[0],
        "accuracy": rows(db, "SELECT guided,count(*) n,sum(action=target) correct,sum(action=book) standard
            FROM decisions GROUP BY guided")?,
        "mistakes": rows(db, "SELECT situation,up,action,target,count(*) n FROM decisions
            WHERE action!=target GROUP BY situation,up,action,target ORDER BY n DESC LIMIT 6")?,
        "rounds": rows(db, "SELECT rowid,* FROM rounds ORDER BY rowid DESC LIMIT 100")?,
        "hands": rows(db, "SELECT * FROM hands WHERE round_id IN (SELECT id FROM rounds ORDER BY rowid DESC LIMIT 100) ORDER BY position")?,
        "decisions": rows(db, "SELECT * FROM decisions WHERE round_id IN (SELECT id FROM rounds ORDER BY rowid DESC LIMIT 100) ORDER BY step")?,
        "sims": rows(db, "SELECT * FROM simulations ORDER BY rowid DESC LIMIT 20")?
    }))
}

fn recent(db: &Connection) -> Result<Value> {
    // Hand rows are inserted in play order inside each round transaction.
    let mut hands = rows(db, "SELECT * FROM hands ORDER BY rowid DESC LIMIT 200")?;
    hands.reverse();
    Ok(json!({
        "hands":hands,
        "rounds":rows(db,"SELECT * FROM rounds WHERE id IN (SELECT round_id FROM hands ORDER BY rowid DESC LIMIT 200)")?,
        "decisions":rows(db,"SELECT * FROM decisions WHERE round_id IN (SELECT round_id FROM hands ORDER BY rowid DESC LIMIT 200)")?
    }))
}

fn store_round(db: &Connection, p: &Value) -> Result<()> {
    let id = p["id"].as_str().ok_or(rusqlite::Error::InvalidQuery)?;
    let inserted = db.execute(
        "INSERT OR IGNORE INTO rounds(id,session,rules,dealer,running,created)
         VALUES(?,?,?,?,?,coalesce(?,CURRENT_TIMESTAMP))",
        params![
            id,
            p["session"].as_str(),
            p["r"],
            p["dealer"],
            p["count"],
            p["created"].as_str()
        ],
    )?;
    if inserted == 0 {
        return Ok(());
    }
    db.execute(
        "INSERT INTO hands SELECT ?1,key,value->>'seat',value->'cards',value->>'bet',value->>'net'
                FROM json_each(?2)",
        params![id, p["hands"]],
    )?;
    db.execute(
        "INSERT INTO decisions SELECT ?1,key,value->>'seat',value->'cards',value->>'label',
                value->>'d',value->>'count',value->>'tc',value->>'guided',value->>'action',
                value->>'book',value->>'best',json_object('rows',value->'odds','hiLo',value->'hiLo',
                'grade',value->'grade','moves',value->'moves') FROM json_each(?2)",
        params![id, p["log"]],
    )?;
    Ok(())
}

pub fn request(db: &mut Connection, path: &str, p: Option<Value>) -> Result<Value> {
    match (path, p) {
        ("settings", None) => Ok(db
            .query_row("SELECT data FROM preferences WHERE id=1", [], |row| {
                row.get(0)
            })
            .optional()?
            .unwrap_or_else(|| json!({}))),
        ("settings", Some(p)) => {
            let tx = db.transaction()?;
            if let Some(rounds) = p["pendingRounds"].as_array() {
                for round in rounds {
                    store_round(&tx, round)?
                }
            }
            tx.execute("INSERT OR REPLACE INTO preferences VALUES(1,?)", [p])?;
            tx.commit()?;
            Ok(json!(true))
        }
        ("simulation", Some(p)) => {
            db.execute(
                "INSERT OR IGNORE INTO simulations(id,rules,results) VALUES(?,?,?)",
                params![p["id"].as_str(), p["r"], p["results"]],
            )?;
            Ok(json!(true))
        }
        ("recent", None) => recent(db),
        ("history", None) => history(db),
        _ => Err(rusqlite::Error::InvalidQuery),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn resume_and_idempotent_history() {
        let mut db = Connection::open_in_memory().unwrap();
        init(&db).unwrap();
        let snapshot = json!({"game":{"hand":2},"pendingRounds":[{
            "id":"r1","session":"s","count":-2,"r":{"wager":25},"dealer":[1,3],
            "hands":[{"cards":[4,6],"seat":1,"bet":1,"net":1.5}],
            "log":[{"seat":1,"cards":[4,6],"action":"Stand","book":"Stand","guided":true,"best":"Stand","odds":[]}]
        }]});
        for _ in 0..2 {
            request(&mut db, "settings", Some(snapshot.clone())).unwrap();
        }
        assert_eq!(request(&mut db, "settings", None).unwrap(), snapshot);
        let results = history(&db).unwrap();
        assert_eq!(results["summary"]["cash_net"], 3750.0);
        assert_eq!(results["accuracy"][0]["correct"], 1);
        assert_eq!(recent(&db).unwrap()["hands"][0]["cards"], "[4,6]");
        let odds: Value =
            serde_json::from_str(results["decisions"][0]["odds"].as_str().unwrap()).unwrap();
        assert_eq!(odds["rows"], json!([]));
        assert!(request(&mut db, "settings", Some(json!({"pendingRounds":[{}]}))).is_err());
        assert_eq!(request(&mut db, "settings", None).unwrap(), snapshot);
    }
}
