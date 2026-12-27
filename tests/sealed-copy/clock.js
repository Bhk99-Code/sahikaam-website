// The sealed copy's clock: starts at 11:00 in the morning in India and runs 20 times as fast.
const real=Date.now,t0=real(),IST=330*6e4,D=864e5,start=Math.floor((t0+IST)/D)*D+11*36e5-IST;Date.now=()=>Math.floor(start+(real()-t0)*20);require("/rz.js");
