/**
 * Panel styles, injected into the closed shadow root. Colors come only from the semantic
 * tokens below; the light theme swaps the tokens, never the rules.
 */
export const CSS = `
:host{color-scheme:dark;
 --cc-bg:#181818;--cc-elevated:#1f1f1f;--cc-surface:#212121;--cc-raised:#2a2a2a;--cc-hover:#232323;
 --cc-line:#2c2c2c;--cc-line-strong:#3a3a3a;
 --cc-text:#ececec;--cc-text-2:#b4b4b4;--cc-muted:#8f8f8f;--cc-placeholder:#858585;
 --cc-accent:#d0f2ae;--cc-accent-hover:#e1ffc4;--cc-accent-ink:#24351c;--cc-accent-text:#d0f2ae;
 --cc-accent-soft:#d0f2ae12;--cc-accent-soft-hover:#d0f2ae1c;--cc-accent-border:#d0f2ae40;--cc-focus:#d0f2ae;
 --cc-warn-text:#d2ab63;--cc-warn-line:#5a4a2a;--cc-warn-bg:#3a2418;--cc-warn-fg:#ffb782;--cc-warn-edge:#533;
 --cc-danger-bg:#7f1d1d;--cc-danger-line:#a33;--cc-fail:#ff9b9b;
 --cc-overlay:#000c;--cc-shadow:0 12px 48px #000a;
 --cc-icon-bg:#242b32;--cc-icon-fg:#91a4b7;--cc-attn-bg:#352b20;--cc-attn-fg:#efbd7f;
 --cc-ok-bg:radial-gradient(circle,#35462a,#252e20);
 --cc-notice-line:#647b4e;--cc-notice-text:#c9d1c4;--cc-notice-strong:#e4f7d2;--cc-notice-sub:#b8c1b4}
:host(.cc-light){color-scheme:light;
 --cc-bg:#ffffff;--cc-elevated:#ffffff;--cc-surface:#f5f5f5;--cc-raised:#ededed;--cc-hover:#f5f5f5;
 --cc-line:#e7e7e7;--cc-line-strong:#d4d4d4;
 --cc-text:#1f1f1f;--cc-text-2:#4b4b4b;--cc-muted:#686868;--cc-placeholder:#737373;
 --cc-accent-text:#3d6a1f;--cc-accent-soft:#eef9e3;--cc-accent-soft-hover:#e4f5d3;--cc-accent-border:#a9cf80;
 --cc-focus:#3d6a1f;
 --cc-warn-text:#855c12;--cc-warn-line:#e2c995;--cc-warn-bg:#fff3e8;--cc-warn-fg:#8a3d0c;--cc-warn-edge:#f1d3bb;
 --cc-danger-bg:#c62828;--cc-danger-line:#b71c1c;--cc-fail:#b3261e;
 --cc-overlay:#0006;--cc-shadow:0 12px 40px #0000002e;
 --cc-icon-bg:#eef1f4;--cc-icon-fg:#5b6b7b;--cc-attn-bg:#fff3e0;--cc-attn-fg:#a15c00;
 --cc-ok-bg:#eef9e3;
 --cc-notice-line:#a9cf80;--cc-notice-text:#3c4a33;--cc-notice-strong:#24351c;--cc-notice-sub:#4d5a45}

.cc-root{position:fixed;top:12px;right:12px;bottom:12px;z-index:2147483646;
 width:clamp(340px,30vw,440px);max-width:calc(100vw - 24px);box-sizing:border-box;
 display:flex;flex-direction:column;border-radius:14px;overflow:hidden;
 background:var(--cc-bg);color:var(--cc-text);border:1px solid var(--cc-line-strong);box-shadow:var(--cc-shadow);
 font:13px/1.5 system-ui,-apple-system,sans-serif}
@media(max-width:600px){.cc-root{inset:0;width:auto;max-width:none;border-radius:0;border:0}}
.cc-root :is(button,input,select,a,.cc-grp):focus-visible,.cc-open:focus-visible,.cc-menu button:focus-visible{
 outline:2px solid var(--cc-focus);outline-offset:2px}
.cc-root ::selection{background:var(--cc-accent);color:var(--cc-accent-ink)}

.cc-hd{display:flex;align-items:center;gap:6px;padding:10px 10px 10px 14px;border-bottom:1px solid var(--cc-line)}
.cc-logo{display:flex;flex:none;margin-right:2px}
.cc-logo svg{width:22px;height:22px}
.cc-hd b{flex:1;min-width:0;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cc-hd :is(.cc-hmore,.cc-x),.cc-lmore,.cc-ftoggle{flex:none;display:grid;place-items:center;width:28px;height:28px;
 padding:0;border-radius:7px;border:0;background:none;color:var(--cc-text-2);cursor:pointer;text-decoration:none}
.cc-hd :is(.cc-hmore,.cc-x):hover,.cc-hmore[aria-expanded="true"],.cc-lmore:hover,.cc-lmore[aria-expanded="true"]{background:var(--cc-raised);color:var(--cc-text)}

.cc-hd:has(+ .cc-tabs:not([hidden])){border-bottom:0;padding-bottom:2px}
.cc-tabs{display:flex;gap:2px;padding:0 8px;border-bottom:1px solid var(--cc-line)}
.cc-tabs[hidden]{display:none}
.cc-tab{margin-bottom:-1px;padding:7px 8px 8px;border:0;border-bottom:2px solid transparent;background:none;
 color:var(--cc-muted);font:inherit;font-weight:600;cursor:pointer;white-space:nowrap}
.cc-tab:hover{color:var(--cc-text)}
.cc-tab[aria-selected="true"]{color:var(--cc-text);border-bottom-color:var(--cc-accent-text)}
.cc-tab:focus-visible{outline-offset:-2px}
.cc-sum{padding:10px 12px;border-bottom:1px solid var(--cc-line)}
.cc-search{position:relative;display:flex;gap:6px}
.cc-search-ico{position:absolute;left:10px;top:50%;transform:translateY(-50%);display:flex;color:var(--cc-muted);pointer-events:none}
.cc-search input{flex:1;min-width:0;box-sizing:border-box;height:34px;padding:0 10px 0 32px;border-radius:9px;
 border:1px solid var(--cc-line-strong);background:var(--cc-surface);color:var(--cc-text);font:inherit}
.cc-search input::placeholder{color:var(--cc-placeholder)}
.cc-search .cc-ftoggle{position:relative;width:34px;height:34px;border:1px solid var(--cc-line-strong);border-radius:9px;background:var(--cc-surface)}
.cc-search .cc-ftoggle:hover,.cc-search .cc-ftoggle[aria-expanded="true"]{background:var(--cc-raised);color:var(--cc-text)}
.cc-ftoggle[aria-pressed="true"]::after{content:"";position:absolute;top:5px;right:5px;width:7px;height:7px;
 border-radius:50%;background:var(--cc-accent-text);box-shadow:0 0 0 2px var(--cc-surface)}

.cc-filters{display:grid;gap:12px;margin-top:8px;padding:10px;border-radius:10px;background:var(--cc-surface)}
.cc-filters[hidden],.cc-range[hidden],.cc-fproj[hidden],.cc-active[hidden]{display:none}
.cc-fset{border:0;margin:0;padding:0;min-width:0}
.cc-fset legend,.cc-fproj>span{padding:0;margin-bottom:4px;font-size:12px;color:var(--cc-muted)}
.cc-ages{display:grid;gap:1px}
.cc-radio,.cc-fcheck{display:flex;align-items:center;gap:9px;padding:4px 6px;border-radius:6px;cursor:pointer}
.cc-radio:hover,.cc-fcheck:hover{background:var(--cc-raised)}
.cc-radio input,.cc-fcheck input{margin:0;flex:none;accent-color:var(--cc-accent-text)}
.cc-radio span,.cc-fcheck span{flex:1;min-width:0}
.cc-n{font-weight:400;color:var(--cc-muted);font-variant-numeric:tabular-nums}
.cc-range{display:flex;flex-wrap:wrap;gap:8px 14px;padding:6px 6px 2px 29px}
.cc-range label{display:flex;align-items:center;gap:6px;color:var(--cc-muted);font-size:12px}
.cc-filters :is(input[type=date],select){box-sizing:border-box;height:30px;padding:0 7px;border-radius:7px;
 border:1px solid var(--cc-line-strong);background:var(--cc-bg);color:var(--cc-text);font:inherit}
.cc-filters input[type=date]{width:136px;cursor:text}
.cc-filters input[type=date]:invalid:not(:focus)::-webkit-datetime-edit{color:transparent}
.cc-filters ::-webkit-calendar-picker-indicator{opacity:.55;cursor:pointer}
.cc-filters ::-webkit-calendar-picker-indicator:hover{opacity:1}
.cc-fproj{display:grid}
.cc-fproj select{width:100%;min-width:0;cursor:pointer}
.cc-fbtns{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px}

.cc-btn,.cc-fbtns button,.cc-empty button,.cc-dlg-btns button,.cc-ft button{box-sizing:border-box;padding:7px 12px;
 border-radius:8px;border:1px solid var(--cc-line-strong);background:var(--cc-raised);color:var(--cc-text);
 font:inherit;cursor:pointer;transition:background .15s,border-color .15s}
.cc-fbtns button:hover,.cc-empty button:hover,.cc-dlg-btns button:hover,.cc-ft button:not(:disabled):hover{border-color:var(--cc-muted)}
.cc-fbtns .cc-reset{background:none;border-color:transparent;color:var(--cc-text-2)}
.cc-fbtns .cc-reset:hover{background:var(--cc-raised);border-color:transparent}

.cc-active{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:8px}
.cc-fchip{display:inline-flex;align-items:center;gap:1px;max-width:100%;box-sizing:border-box;padding:1px 2px 1px 10px;
 border-radius:999px;border:1px solid var(--cc-accent-border);background:var(--cc-accent-soft);color:var(--cc-accent-text);font-size:12px}
.cc-fchip>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cc-fchip button{flex:none;display:grid;place-items:center;width:22px;height:22px;padding:0;border:0;border-radius:50%;
 background:none;color:inherit;cursor:pointer}
.cc-fchip button:hover{background:var(--cc-accent-soft-hover)}
.cc-fclear{border:0;background:none;padding:2px 6px;color:var(--cc-text-2);font:inherit;font-size:12px;cursor:pointer;border-radius:6px}
.cc-fclear:hover{background:var(--cc-raised);color:var(--cc-text)}
.cc-ico-sm{width:12px;height:12px}

.cc-lhd{display:flex;align-items:center;gap:4px;min-height:40px;box-sizing:border-box;padding:4px 8px 4px 14px;
 border-bottom:1px solid var(--cc-line)}
.cc-lhd[hidden]{display:none}
.cc-allwrap{flex:1;min-width:0;display:flex;align-items:center;gap:10px;color:var(--cc-text-2);cursor:pointer}
.cc-allwrap input{margin:0;flex:none;cursor:pointer;accent-color:var(--cc-accent-text)}
.cc-allwrap input:disabled{cursor:default}
.cc-total{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cc-sort{flex:0 1 auto;min-width:0;max-width:50%;height:28px;padding:0 28px 0 10px;border:0;border-radius:7px;
 appearance:none;background:no-repeat linear-gradient(45deg,transparent 50%,currentColor 50%) right 15px center/5px 5px,
 no-repeat linear-gradient(135deg,currentColor 50%,transparent 50%) right 10px center/5px 5px;
 color:var(--cc-text-2);font:inherit;cursor:pointer;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
.cc-sort:hover{background-color:var(--cc-raised);color:var(--cc-text)}

.cc-menu{position:fixed;inset:auto;margin:0;min-width:190px;max-width:min(300px,calc(100vw - 24px));padding:4px;
 border:1px solid var(--cc-line-strong);border-radius:10px;background:var(--cc-elevated);color:var(--cc-text);
 box-shadow:var(--cc-shadow);font:13px/1.4 system-ui,-apple-system,sans-serif}
.cc-menu button{display:block;width:100%;padding:7px 10px;border:0;border-radius:6px;background:none;color:inherit;
 font:inherit;text-align:left;cursor:pointer}
.cc-menu button:not(:disabled):hover,.cc-menu button:focus-visible{background:var(--cc-raised)}
.cc-menu button:disabled{opacity:.4;cursor:default}
.cc-menu-section{padding:8px 10px 3px;font-size:11px;color:var(--cc-muted);border-top:1px solid var(--cc-line);margin-top:4px}
.cc-menu [role=menuitemradio]{display:flex;align-items:center;gap:8px}
.cc-menu [role=menuitemradio]::after{content:"";margin-left:auto;width:7px;height:12px;border:solid transparent;
 border-width:0 2px 2px 0;transform:rotate(45deg) translate(-2px,-2px)}
.cc-menu [aria-checked="true"]::after{border-color:var(--cc-accent-text)}

.cc-list{overflow:auto;flex:1;min-height:0;padding-bottom:12px;box-sizing:border-box}
.cc-row{display:flex;gap:10px;align-items:center;min-height:36px;box-sizing:border-box;padding:6px 12px 6px 14px;cursor:pointer}
.cc-row:hover{background:var(--cc-hover)}
.cc-row input{margin:0;flex:none;cursor:pointer;accent-color:var(--cc-accent-text)}
.cc-row:has(input:checked){background:var(--cc-accent-soft)}
.cc-row:has(input:checked):hover{background:var(--cc-accent-soft-hover)}
.cc-row.cc-prot .cc-t{color:var(--cc-text-2)}
.cc-row.cc-in-grp{padding-left:32px}
.cc-t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cc-age{color:var(--cc-muted);font-variant-numeric:tabular-nums;flex:none;min-width:30px;text-align:right}
.cc-lock{flex:none;display:grid;place-items:center;width:24px;height:24px;padding:0;border:0;border-radius:6px;
 background:none;color:var(--cc-muted);cursor:pointer;opacity:0}
.cc-row:hover .cc-lock,.cc-lock:focus-visible{opacity:1}
.cc-lock:hover{background:var(--cc-raised);color:var(--cc-text)}
.cc-lock[aria-pressed="true"]{color:var(--cc-accent-text)}
@media(hover:none){.cc-lock{opacity:.7}}
.cc-tag{flex:none;display:inline-flex;align-items:center;gap:3px;padding:0 6px 0 4px;border-radius:5px;
 border:1px solid var(--cc-warn-line);color:var(--cc-warn-text);font-size:11px;line-height:18px;white-space:nowrap}
.cc-tag-info{padding-left:6px;border-color:var(--cc-line-strong);color:var(--cc-muted)}

.cc-grp{display:flex;align-items:center;gap:10px;padding:8px 12px 8px 14px;border-top:1px solid var(--cc-line);
 background:var(--cc-bg);cursor:pointer;position:sticky;top:0;z-index:1;transition:background .12s}
.cc-grp:hover{background:var(--cc-hover)}
.cc-grp-ico{flex:none;width:28px;height:28px;border-radius:8px;display:grid;place-items:center;
 background:var(--cc-accent-soft);color:var(--cc-accent-text);border:1px solid var(--cc-accent-border)}
.cc-grp-txt{flex:1;min-width:0;display:grid;gap:1px}
.cc-grp-name{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cc-grp-meta{color:var(--cc-muted);font-size:11.5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cc-grp-hint{flex:none;color:var(--cc-muted);font-size:12px}
.cc-grp:hover .cc-grp-hint{color:var(--cc-text-2)}
.cc-grp-chev{flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:6px;color:var(--cc-muted);
 transition:transform .15s ease,color .12s}
.cc-grp[aria-expanded="true"] .cc-grp-chev{transform:rotate(180deg)}
.cc-grp:hover .cc-grp-chev{color:var(--cc-text)}
.cc-grp button{flex:none;padding:4px 10px;border-radius:7px;border:1px solid var(--cc-accent-border);
 background:var(--cc-accent-soft);color:var(--cc-accent-text);cursor:pointer;font:inherit;font-size:12px;font-weight:600}
.cc-grp button:hover{background:var(--cc-accent-soft-hover)}

.cc-ft{display:grid;gap:8px;padding:10px 12px 12px;border-top:1px solid var(--cc-line);background:var(--cc-bg)}
.cc-ft[hidden]{display:none}
.cc-ft-info{display:flex;flex-wrap:wrap;gap:2px 10px;font-size:12px;color:var(--cc-muted)}
.cc-ft-info .cc-sel{color:var(--cc-accent-text);font-weight:600}
.cc-hidden{color:var(--cc-warn-text)}
.cc-note{flex-basis:100%;white-space:pre-line}
.cc-hidden[hidden],.cc-note[hidden]{display:none}
.cc-ft-btns{display:flex;flex-wrap:wrap;gap:8px}
.cc-ft-btns button{flex:1 1 130px;padding:9px 12px}
.cc-ft>button{width:100%;padding:9px 12px}
.cc-ft button:disabled{opacity:.45;cursor:not-allowed}
.cc-ft .cc-primary,.cc-ft .cc-back,.cc-dlg-btns .cc-ok:not(.cc-danger){
 background:var(--cc-accent);border-color:var(--cc-accent);color:var(--cc-accent-ink);font-weight:600}
.cc-ft .cc-primary:not(:disabled):hover,.cc-ft .cc-back:hover,.cc-dlg-btns .cc-ok:not(.cc-danger):hover{
 background:var(--cc-accent-hover);border-color:var(--cc-accent-hover)}

.cc-news{display:flex;align-items:center;gap:10px;padding:8px 10px 8px 14px;background:var(--cc-accent-soft);
 color:var(--cc-text-2);border-bottom:1px solid var(--cc-line);font-size:12px}
.cc-news[hidden]{display:none}
.cc-news span{flex:1;min-width:0}
.cc-news button{flex:none;padding:3px 8px;border:1px solid var(--cc-accent-border);border-radius:6px;background:none;
 color:var(--cc-accent-text);font:inherit;cursor:pointer}
.cc-news button:hover{background:var(--cc-accent-soft-hover)}
.cc-warn{padding:8px 14px;background:var(--cc-warn-bg);color:var(--cc-warn-fg);border-bottom:1px solid var(--cc-warn-edge)}
.cc-warn[hidden]{display:none}
.cc-dlg{position:absolute;inset:0;z-index:2;background:var(--cc-overlay);display:flex;align-items:center;justify-content:center;padding:20px}
.cc-dlg>div{background:var(--cc-elevated);border:1px solid var(--cc-line-strong);border-radius:12px;padding:16px;
 width:100%;max-width:360px;max-height:100%;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;
 box-shadow:var(--cc-shadow)}
.cc-dlg h3{margin:0 0 8px;font-size:15px;overflow-wrap:anywhere}
.cc-dlg p{margin:0 0 14px;color:var(--cc-text-2);white-space:pre-line;overflow:auto;min-height:0}
.cc-dlg-items{max-height:170px;overflow:auto;margin:0 0 14px;padding:8px 8px 8px 28px;
 border:1px solid var(--cc-line-strong);border-radius:8px;color:var(--cc-text);background:var(--cc-surface)}
.cc-dlg-items li{padding:2px 0;overflow-wrap:anywhere}
.cc-dlg .cc-danger{background:var(--cc-danger-bg);border-color:var(--cc-danger-line);color:#fff}
.cc-dlg-btns{display:flex;flex-wrap:wrap;gap:8px;flex:none}
.cc-dlg-btns button{flex:1 1 120px;padding:9px 12px}

.cc-prog{padding:24px 20px;display:flex;flex-direction:column;gap:12px;min-height:100%;box-sizing:border-box;
 justify-content:center;text-align:center}
.cc-prog>.cc-bar{width:100%;max-width:280px;margin:0 auto}
.cc-prog>.cc-stat{font-size:15px;font-weight:600}
.cc-prog>.cc-fail{text-align:left}
.cc-spin{width:64px;height:64px;margin:0 auto 8px;border-radius:50%;
 background:conic-gradient(from 0deg,transparent 0deg,var(--cc-accent-text) 300deg,transparent 360deg);
 -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 5px),#000 calc(100% - 4px));
 mask:radial-gradient(farthest-side,transparent calc(100% - 5px),#000 calc(100% - 4px));animation:cc-spin 1.1s linear infinite}
@keyframes cc-spin{to{transform:rotate(1turn)}}
.cc-stat{margin:0;font:inherit}
.cc-bar{height:6px;border-radius:3px;background:var(--cc-line);overflow:hidden}
.cc-bar>i{display:block;height:100%;background:var(--cc-accent-text);transition:width .2s}
.cc-fail{color:var(--cc-fail);font-size:12px;max-height:140px;overflow:auto}
.cc-fail div{padding:2px 0}
.cc-result{text-align:center;padding:24px 14px 14px}
.cc-result-icon{width:80px;height:80px;margin:0 auto 18px;border-radius:50%;
 color:var(--cc-icon-fg);background:var(--cc-icon-bg);display:grid;place-items:center}
.cc-result-icon svg{width:64px;height:64px;fill:none;stroke:currentColor;stroke-width:2.5;
 stroke-linecap:round;stroke-linejoin:round}
.cc-result-icon circle{stroke-width:1;opacity:.35}
.cc-success .cc-result-icon{color:var(--cc-accent-text);background:var(--cc-ok-bg);
 box-shadow:0 0 0 7px var(--cc-accent-soft);animation:cc-pop .55s cubic-bezier(.2,.8,.2,1) both}
.cc-success .cc-check{stroke-dasharray:40;stroke-dashoffset:0;animation:cc-check .4s .2s ease both}
.cc-result-kicker{margin:0 0 6px;color:var(--cc-muted);font-size:11px;letter-spacing:.1em;text-transform:uppercase}
.cc-success .cc-result-kicker{color:var(--cc-accent-text)}
.cc-result .cc-stat{font-size:23px;line-height:1.25;font-weight:600;letter-spacing:-.5px}
.cc-result-copy{margin:10px auto 0;color:var(--cc-text-2);max-width:300px;line-height:1.6}
.cc-result-notice{margin:16px auto 0;max-width:340px;padding:12px 14px;text-align:left;
 border:1px solid var(--cc-notice-line);border-radius:10px;background:var(--cc-accent-soft);color:var(--cc-notice-text);line-height:1.45}
.cc-result-notice strong{display:block;margin-bottom:5px;color:var(--cc-notice-strong);font-size:13px}
.cc-result-notice span{display:block;color:var(--cc-notice-sub);font-size:12px}
.cc-attention .cc-result-icon{color:var(--cc-attn-fg);background:var(--cc-attn-bg)}
.cc-ft .cc-back{font-weight:600;padding:10px 12px}
.cc-review{margin:16px auto 0;max-width:340px;padding:12px 14px;text-align:left;border:1px solid var(--cc-line);
 border-radius:10px;background:var(--cc-surface);line-height:1.45}
.cc-review strong{display:block;margin-bottom:3px;color:var(--cc-text);font-size:13px}
.cc-review span{display:block;color:var(--cc-text-2);font-size:12px}
.cc-review-actions{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin-top:10px}
.cc-review .cc-review-leave{padding:8px 14px;border:1px solid var(--cc-accent);border-radius:8px;
 background:var(--cc-accent);color:var(--cc-accent-ink);font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.cc-review .cc-review-leave:hover{background:var(--cc-accent-hover)}
.cc-review .cc-review-later,.cc-report{background:none;border:none;padding:0;color:var(--cc-muted);cursor:pointer;
 text-decoration:underline;font:inherit}
.cc-review .cc-review-later{font-size:12px}
.cc-review button:focus-visible{outline:2px solid var(--cc-focus);outline-offset:2px}
.cc-report{display:inline-block;margin-top:8px;font-size:12px}
.cc-retry{background:none;border:none;padding:0;color:inherit;font:inherit;font-weight:600;text-decoration:underline;cursor:pointer}
.cc-empty{padding:40px 24px;text-align:center;color:var(--cc-muted)}
.cc-empty b{display:block;color:var(--cc-text);font-size:15px;margin-bottom:6px}
.cc-empty button{margin-top:14px}

@keyframes cc-pop{from{opacity:0;transform:scale(.75)}to{opacity:1;transform:scale(1)}}
@keyframes cc-check{from{stroke-dashoffset:40}to{stroke-dashoffset:0}}
@media(prefers-reduced-motion:reduce){
 .cc-success .cc-result-icon,.cc-success .cc-check{animation:none}
 .cc-bar>i,.cc-ft .cc-back,.cc-grp-chev,.cc-grp,.cc-btn,.cc-ft button{transition:none}
}
.cc-skel{height:100%;overflow:hidden;-webkit-mask-image:linear-gradient(#000 55%,transparent);mask-image:linear-gradient(#000 55%,transparent)}
.cc-skel-row{display:flex;gap:10px;align-items:center;height:36px;padding:0 12px 0 14px}
.cc-skel-row i{flex:none;width:14px;height:14px;border-radius:4px}
.cc-skel-row b{display:block;height:9px;border-radius:5px}
.cc-skel-row em{width:26px;height:8px;border-radius:4px;margin-left:auto}
.cc-skel-row i,.cc-skel-row b,.cc-skel-row em{background:linear-gradient(100deg,var(--cc-line) 40%,var(--cc-line-strong) 50%,var(--cc-line) 60%);
 background-size:200% 100%;background-attachment:fixed;animation:cc-shimmer 1.6s linear infinite}
.cc-list:has(.cc-skel){overflow:hidden}
@keyframes cc-shimmer{from{background-position:150% 0}to{background-position:-50% 0}}
@media(prefers-reduced-motion:reduce){.cc-skel-row i,.cc-skel-row b,.cc-skel-row em,.cc-spin{animation:none}}
.cc-open{position:fixed;right:16px;bottom:16px;z-index:2147483646;display:flex;align-items:center;gap:8px;
 padding:10px 16px;border-radius:12px;border:1px solid var(--cc-accent);background:var(--cc-accent);
 color:var(--cc-accent-ink);cursor:pointer;font:600 13px system-ui,sans-serif;box-shadow:0 4px 20px #0006}
.cc-open:hover{background:var(--cc-accent-hover)}
`;
