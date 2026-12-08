/* One look for streaming service names everywhere: the same colored tags as 配信中. */
(()=>{
 const MAIN={"Netflix":["Netflix","netflix"],"Prime Video":["Prime","prime"],"Amazon Prime Video":["Prime","prime"],"U-NEXT":["U-NEXT","unext"],"Hulu":["Hulu","hulu"],"Disney+":["Disney+","disney"],"Disney Plus":["Disney+","disney"]};
 const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
 const chip=name=>{const main=MAIN[name];return '<span class="svcTag '+(main?main[1]:"other")+'">'+esc(main?main[0]:name)+'</span>'};
 const list=names=>'<span class="svcTags">'+[...new Set(names||[])].map(chip).join("")+'</span>';
 globalThis.CinelvaServiceTags={chip,list};
 if(globalThis.document?.head){
  const style=document.createElement("style");
  style.textContent=".svcTags{display:inline-flex;flex-wrap:wrap;gap:4px;vertical-align:middle;margin:2px 0}.svcTag{display:inline-block;font-size:12px;font-weight:700;line-height:1.5;color:#fff!important;background:#666;border-radius:4px;padding:1px 7px}.svcTag.netflix{background:#b20710}.svcTag.prime{background:#1a6fb5}.svcTag.unext{background:#222;border:1px solid #666}.svcTag.hulu{background:#1c7c54}.svcTag.disney{background:#123a7a}";
  document.head.append(style);
 }
})();
