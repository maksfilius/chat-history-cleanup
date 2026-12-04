/** Panel styles, injected into the closed shadow root. */
export const CSS = `
:host{--cc-accent:#d0f2ae;--cc-accent-hover:#e1ffc4;--cc-accent-ink:#24351c;
 --cc-accent-soft:#d0f2ae12;--cc-accent-border:#d0f2ae40}
.cc-root{position:fixed;right:16px;bottom:16px;z-index:2147483646;width:420px;max-height:78vh;
 display:flex;flex-direction:column;border-radius:12px;overflow:hidden;
 background:#181818;color:#ececec;border:1px solid #333;box-shadow:0 8px 40px #000a;
 font:13px/1.5 system-ui,-apple-system,sans-serif}
.cc-hd{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #2c2c2c}
.cc-hd b{font-size:14px}
.cc-total{flex:1;min-width:0;color:#8b8b8b;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cc-sum{padding:10px 14px;border-bottom:1px solid #2c2c2c}
.cc-selrow{display:flex;align-items:center;gap:6px;margin-top:8px;flex-wrap:wrap}
.cc-selinfo{flex:1;display:flex;flex-direction:column;white-space:nowrap}
.cc-sel{color:#9b9b9b}
.cc-selrow:has(.cc-none:not(:disabled)) .cc-sel{color:var(--cc-accent)}
.cc-selrow button,.cc-search button,.cc-filters button,.cc-empty button{background:#272727;border:1px solid #424242;border-radius:7px;color:#e0e0e0;
 cursor:pointer;padding:5px 10px;font:inherit;transition:background .15s,border-color .15s}
.cc-selrow button:not(:disabled):hover,.cc-search button:hover,.cc-filters button:hover,.cc-empty button:hover{background:#343434;border-color:#626262}
.cc-selrow :is(.cc-inv,.cc-none){background:none;border-color:transparent;color:#b4b4b4}
.cc-selrow :is(.cc-inv,.cc-none):not(:disabled):hover{background:#262626;border-color:transparent;color:#ececec}
.cc-selrow .cc-all{background:var(--cc-accent-soft);border-color:var(--cc-accent-border);color:var(--cc-accent)}
.cc-selrow .cc-all:not(:disabled):hover{background:#d0f2ae24;border-color:var(--cc-accent)}
.cc-selrow button:disabled{opacity:.4;cursor:not-allowed}
.cc-rules{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:9px}
.cc-rules[hidden]{display:none}
.cc-root :is(button,input,select,a,.cc-grp):focus-visible,.cc-open:focus-visible{outline:2px solid var(--cc-accent);outline-offset:3px}
.cc-hd .cc-help{flex:none;width:20px;height:20px;display:grid;place-items:center;border-radius:50%;
 border:1px solid #3a3a3a;color:#9b9b9b;text-decoration:none;font-size:12px;line-height:1}
.cc-hd .cc-help:hover{color:#ececec;border-color:#626262}
.cc-search{display:flex;gap:6px}
.cc-search input{flex:1;min-width:0;box-sizing:border-box;height:32px;padding:0 9px;border-radius:7px;
 border:1px solid #3a3a3a;background:#202020;color:#ececec;font:inherit}
.cc-search input::placeholder{color:#7a7a7a}
.cc-search .cc-ftoggle{position:relative;flex:none;width:32px;height:32px;padding:0;display:grid;place-items:center;color:#b4b4b4}
.cc-search .cc-ftoggle[aria-expanded="true"]{background:#303030;color:#ececec}
.cc-ftoggle[aria-pressed="true"]::after{content:"";position:absolute;top:5px;right:5px;width:6px;height:6px;border-radius:50%;background:var(--cc-accent)}
.cc-filters{display:grid;gap:6px;margin-top:6px;font-size:12px;color:#9b9b9b}
.cc-frow{display:flex;align-items:center;gap:6px;min-width:0}
.cc-filters[hidden]{display:none}
.cc-filters input,.cc-filters select{min-width:0;box-sizing:border-box;height:28px;padding:0 6px;border-radius:6px;
 border:1px solid #3a3a3a;background:#202020;color:#ececec;font:inherit;color-scheme:dark}
.cc-filters select{flex:1;cursor:pointer}
.cc-flabel{white-space:nowrap}
.cc-date{position:relative;display:flex}
.cc-filters input[type=date]{width:118px;cursor:text}
.cc-filters input[type=date]:invalid:not(:focus)::-webkit-datetime-edit{color:transparent}
.cc-date:has(input:invalid:not(:focus))::before{content:attr(data-ph);position:absolute;left:7px;top:50%;
 transform:translateY(-50%);color:#7a7a7a;pointer-events:none}
.cc-filters .cc-reset{margin-left:auto;background:none;border-color:transparent;color:#b4b4b4;padding:4px 6px}
.cc-filters .cc-reset:not(:disabled):hover{background:#262626;border-color:transparent;color:#ececec}
.cc-filters .cc-reset:disabled{opacity:.4;cursor:default}
.cc-filters ::-webkit-calendar-picker-indicator{opacity:.55;cursor:pointer}
.cc-filters ::-webkit-calendar-picker-indicator:hover{opacity:1}
.cc-hidden{color:#c8a15a;font-size:12px}
.cc-empty button{margin-top:12px}
.cc-review{margin:16px auto 0;max-width:330px;display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;
 justify-content:center;color:#b4b4b4;font-size:12px}
.cc-review a{color:var(--cc-accent)}
.cc-review button,.cc-report{background:none;border:none;padding:0;color:#9b9b9b;cursor:pointer;
 text-decoration:underline;font:inherit}
.cc-report{display:inline-block;margin-top:8px;font-size:12px}
.cc-note{margin-top:6px;color:#8b8b8b;font-size:12px;white-space:pre-line}
.cc-grp{display:flex;align-items:center;gap:8px;padding:9px 14px 7px;border-top:1px solid #2c2c2c;
 background:#1c1c1c;cursor:pointer;position:sticky;top:0}
.cc-grp:hover{background:#222}
.cc-grp-chev{flex:none;width:14px;height:14px;position:relative}
.cc-grp-chev::before{content:"";position:absolute;top:3px;left:3px;width:7px;height:7px;
 border-right:2px solid #b4b4b4;border-bottom:2px solid #b4b4b4;
 transform:rotate(-45deg);transform-origin:60% 60%;transition:transform .13s ease}
.cc-grp[aria-expanded="true"] .cc-grp-chev::before{transform:rotate(45deg)}
.cc-grp:hover .cc-grp-chev::before{border-color:#ececec}
.cc-grp-hint{color:#7a7a7a;font-size:12px;flex:none}
.cc-grp:hover .cc-grp-hint{color:#9b9b9b}
.cc-grp-name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cc-grp-meta{color:#8b8b8b;font-size:12px;flex:1;white-space:nowrap}
.cc-grp button{background:none;border:none;color:var(--cc-accent);cursor:pointer;padding:0;font:inherit;flex:none}
.cc-row.cc-in-grp{padding-left:32px}
.cc-chip{padding:4px 9px;border-radius:999px;border:1px solid #3a3a3a;background:#222;color:#d4d4d4;cursor:pointer;font:12px system-ui,sans-serif}
.cc-chip[aria-pressed="true"]{background:var(--cc-accent-soft);border-color:var(--cc-accent-border);color:var(--cc-accent)}
.cc-chip:disabled{opacity:.35;cursor:not-allowed}
.cc-chip b{font-weight:600;opacity:.75;margin-left:5px}
.cc-list{overflow:auto;flex:1;min-height:0}
.cc-lock{background:none;border:none;cursor:pointer;padding:0 2px;font-size:12px;flex:none;opacity:.3}
.cc-lock[aria-pressed="true"]{opacity:1}
.cc-row.cc-prot .cc-t{color:#9b9b9b}
.cc-row{display:flex;gap:10px;align-items:center;padding:8px 14px;cursor:pointer}
.cc-row:hover{background:#232323}
.cc-row input{margin:0;flex:none;cursor:pointer;accent-color:var(--cc-accent)}
.cc-row:has(input:checked){background:var(--cc-accent-soft)}
.cc-row:has(input:checked):hover{background:#d0f2ae1c}
.cc-t{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cc-age{color:#8b8b8b;font-variant-numeric:tabular-nums;flex:none}
.cc-tag{font-size:11px;color:#c8a15a;border:1px solid #5a4a2a;border-radius:4px;padding:0 5px;flex:none}
.cc-ft{padding:12px 14px;border-top:1px solid #2c2c2c;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.cc-ft button{flex:1 1 auto;min-width:120px;padding:8px;border-radius:8px;border:1px solid #3a3a3a;background:#2a2a2a;color:#ececec;cursor:pointer}
.cc-ft button:disabled{opacity:.45;cursor:not-allowed}
.cc-x{background:none;border:none;color:#9b9b9b;font-size:18px;cursor:pointer;line-height:1}
.cc-warn{padding:8px 14px;background:#3a2418;color:#ffb782;border-bottom:1px solid #533}
.cc-dlg{position:absolute;inset:0;background:#000c;display:flex;align-items:center;justify-content:center;padding:20px}
.cc-dlg>div{background:#1f1f1f;border:1px solid #3a3a3a;border-radius:10px;padding:16px;max-width:330px;
 max-height:100%;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden}
.cc-dlg h3{margin:0 0 8px;font-size:14px}
.cc-dlg p{margin:0 0 14px;color:#b4b4b4;white-space:pre-line;overflow:auto;min-height:0}
.cc-dlg-items{max-height:150px;overflow:auto;margin:0 0 14px;padding:8px 8px 8px 28px;
 border:1px solid #393939;border-radius:7px;color:#c9c9c9;background:#181818}
.cc-dlg-items li{padding:2px 0;overflow-wrap:anywhere}
.cc-dlg .cc-danger{background:#7f1d1d;border-color:#a33}
.cc-dlg-btns{display:flex;gap:8px;flex:none}
.cc-dlg-btns button{flex:1;padding:8px;border-radius:8px;border:1px solid #3a3a3a;background:#2a2a2a;color:#ececec;cursor:pointer}
.cc-ft .cc-primary,.cc-ft .cc-back,.cc-dlg-btns .cc-ok:not(.cc-danger){
 background:var(--cc-accent);border-color:var(--cc-accent);color:var(--cc-accent-ink);font-weight:600}
.cc-ft .cc-primary:not(:disabled):hover,.cc-ft .cc-back:hover,.cc-dlg-btns .cc-ok:not(.cc-danger):hover{
 background:var(--cc-accent-hover);border-color:var(--cc-accent-hover)}
.cc-prog{padding:14px;display:flex;flex-direction:column;gap:10px}
.cc-stat{margin:0;font:inherit}
.cc-bar{height:6px;border-radius:3px;background:#2c2c2c;overflow:hidden}
.cc-bar>i{display:block;height:100%;background:var(--cc-accent);transition:width .2s}
.cc-result{text-align:center;padding:18px 12px 12px}
.cc-result-icon{width:80px;height:80px;margin:0 auto 18px;border-radius:50%;
 color:#91a4b7;background:#242b32;display:grid;place-items:center}
.cc-result-icon svg{width:64px;height:64px;fill:none;stroke:currentColor;stroke-width:2.5;
 stroke-linecap:round;stroke-linejoin:round}
.cc-result-icon circle{stroke-width:1;opacity:.35}
.cc-success .cc-result-icon{color:var(--cc-accent);background:radial-gradient(circle,#35462a,#252e20);
 box-shadow:0 0 0 7px #d0f2ae09,0 0 35px #d0f2ae12;animation:cc-pop .55s cubic-bezier(.2,.8,.2,1) both}
.cc-success .cc-check{stroke-dasharray:40;stroke-dashoffset:0;animation:cc-check .4s .2s ease both}
.cc-result-kicker{margin:0 0 6px;color:#a9b1ba;font-size:11px;letter-spacing:.1em;text-transform:uppercase}
.cc-success .cc-result-kicker{color:var(--cc-accent)}
.cc-result .cc-stat{font-size:23px;line-height:1.25;font-weight:600;letter-spacing:-.5px}
.cc-result-copy{margin:10px auto 0;color:#a4a4a4;max-width:290px;line-height:1.6}
.cc-result-notice{margin:16px auto 0;max-width:330px;padding:12px 14px;text-align:left;
 border:1px solid #647b4e;border-radius:10px;background:#d0f2ae12;color:#c9d1c4;line-height:1.45}
.cc-result-notice strong{display:block;margin-bottom:5px;color:#e4f7d2;font-size:13px}
.cc-result-notice span{display:block;color:#b8c1b4;font-size:12px}
.cc-attention .cc-result-icon{color:#efbd7f;background:#352b20}
.cc-ft .cc-back{font:600 13px system-ui,sans-serif;
 padding:10px 12px;transition:background .15s}
.cc-empty{padding:36px 24px;text-align:center;color:#9b9b9b}
.cc-empty b{display:block;color:#ececec;font-size:15px;margin-bottom:6px}
@keyframes cc-pop{from{opacity:0;transform:scale(.75)}to{opacity:1;transform:scale(1)}}
@keyframes cc-check{from{stroke-dashoffset:40}to{stroke-dashoffset:0}}
@media(prefers-reduced-motion:reduce){
 .cc-success .cc-result-icon,.cc-success .cc-check{animation:none}
 .cc-bar>i,.cc-selrow button,.cc-ft .cc-back{transition:none}
}
.cc-fail{color:#ff9b9b;font-size:12px;max-height:140px;overflow:auto}
.cc-fail div{padding:2px 0}
.cc-open{position:fixed;right:16px;bottom:16px;z-index:2147483646;display:flex;align-items:center;gap:8px;
 padding:10px 16px;border-radius:12px;border:1px solid var(--cc-accent);background:var(--cc-accent);
 color:var(--cc-accent-ink);cursor:pointer;font:600 13px system-ui,sans-serif;box-shadow:0 4px 20px #0008}
.cc-open:hover{background:var(--cc-accent-hover)}
`;
