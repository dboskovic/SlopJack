import {simulate,odds,hiLoOdds} from './engine.mjs'
onmessage=({data:{g,r,N}})=>postMessage(g?{odds:odds(g),hiLo:hiLoOdds(g)}:simulate(r,N))
