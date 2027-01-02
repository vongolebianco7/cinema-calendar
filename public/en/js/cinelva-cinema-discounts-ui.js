(()=>{
 'use strict';
 const host=document.getElementById('discounts'),D=globalThis.CinelvaCinemaDiscounts;
 if(!host||!D)return;
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const domains=['www.tohotheater.jp','www.toho-one.com','entm.auone.jp','www.saisoncard.co.jp','www.aeoncinema.com','www.aeon.co.jp','109cinemas.net','help.tjoy.jp','tjoy.jp','www.cinemasunshine.co.jp','help.fod.fujitv.co.jp','www.mcc-9.jp','cinema.korona.co.jp','www.smt-cinema.com','www.unitedcinemas.jp','life.bs.benefit-one.inc','bscontents.benefit-one.inc','bs.benefit-one.inc','www.ent.lawson.co.jp','www.tjoy.co.jp','www.ttcg.jp','kinocinema.jp','www.cinemart.co.jp','www.oscinemas.net','www.forum-movie.net','jaf.or.jp','epotoku.eposcard.co.jp','tjoy.jp','www.smt-cinema.com'];
 const official=value=>{try{const u=new URL(value);return u.protocol==='https:'&&domains.includes(u.hostname)&&!u.username&&!u.password?esc(u.href):'';}catch(_){return '';}};
 const money=value=>Number(value).toLocaleString('ja-JP')+'円';
 const price=o=>o?o.maxPrice&&o.maxPrice!==o.price?money(o.price).replace('円','')+'〜'+money(o.maxPrice):money(o.price):'未掲載';
 const dayLabel=date=>{const d=new Date(date+'T00:00:00Z');return `${d.getUTCMonth()+1}/${d.getUTCDate()}（${'日月火水木金土'[d.getUTCDay()]}）`;};
 const labels={public:'登録不要',member:'会員向け',card:'対象カードが必要'};
 const prefectures='北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県'.split(' ');
 const shortNames={toho:'TOHO',aeon:'イオン',109:'109',tjoy:'T・ジョイ',sunshine:'サンシャイン',smt:'MOVIX',united:'ユナイテッド',ttcg:'テアトル',corona:'コロナ',forum:'フォーラム',kino:'キノシネマ',cinemart:'シネマート',os:'OS','central-miyazaki':'セントラル'};
 const chainMarks={toho:'T',aeon:'A',109:'109',tjoy:'TJ',sunshine:'S',smt:'M',united:'UC',ttcg:'T',corona:'C',forum:'F',kino:'K',cinemart:'C',os:'OS','central-miyazaki':'C'};
 const chainBadge=(id,name)=>`<span class="discountChainLogo discountChainLogo-${esc(id)}" role="img" aria-label="${esc(name)}" title="${esc(name)}"><svg class="discountChainMark" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><rect x="1" y="1" width="18" height="18" rx="5"></rect><text x="10" y="13.5" text-anchor="middle">${esc(chainMarks[id]||'映')}</text></svg><span class="discountChainWordmark">${esc(shortNames[id]||name)}</span></span>`;
 const winnerText=chains=>chains.length?chains.map(c=>shortNames[c.id]||c.name).join('・'):'系列未掲載';
 const params=new URLSearchParams(location.search),named=params.get('discountTheater')||'';
 let data=null,requestedPrefecture=params.get('discountPrefecture')||params.get('prefecture')||'';
 /* Memberships/cards the visitor can say they hold; matched to offers by offer id. */
 const OWN=[{key:'ponta',label:'Pontaパス／シアター割',ids:['ponta']},{key:'saison',label:'セゾン・UCカード',ids:['saison']},{key:'tohoone',label:'TOHO-ONE',ids:['toho-one']},{key:'fod',label:'FODプレミアム',ids:['fod']},{key:'benefit',label:'ベネフィット・ステーション',ids:['benefit']},{key:'aeon',label:'イオンカード／ワタシアタープラス',ids:['minions','aeon-card-thanks','aeon-plus-monday','aeon-plus-first','aeon-plus-night','aeon-plus-wednesday']},{key:'c109',label:'109シネマポイント',ids:['109-member-tuesday','109-member-late-1500','109-member-late-1400']},{key:'kinezo',label:'KINEZO',ids:['kinezo']},{key:'jaf',label:'JAF会員',ids:['jaf']},{key:'epos',label:'エポスカード',ids:['epos','epos-yurakucho']}];
 const OWN_MEMO='cinelva-discount-owned-v1';
 /* Original card faces: a colour pair and a symbol of what each card does. No company logos. */
 const OWN_ICON={ponta:['#2b8ae0','#144a86','<path d="M13 9l9 5-9 5z"/>'],saison:['#35a06a','#155a38','<path d="M16 7c4 0 7 3 7 7-4 0-7-3-7-7zm0 0c-4 0-7 3-7 7 4 0 7-3 7-7zm0 7v7" stroke="#fff" stroke-width="1.6"/>'],tohoone:['#e2503f','#8e1c12','<path d="M16 7l2 4.6 5 .5-3.8 3.3 1.1 4.9-4.3-2.6-4.3 2.6 1.1-4.9L9 12.1l5-.5z"/>'],fod:['#9b63d6','#4b2483','<path d="M8 9h16v10H8z" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M14 11.500l5 2.500-5 2.500z"/>'],benefit:['#f0a320','#9a5a00','<path d="M9 13h14v8H9zm-1-4h16v3H8zM15 9h2v12h-2z"/><path d="M16 9c-1-3-5-3-4-1s4 1 4 1zm0 0c1-3 5-3 4-1s-4 1-4 1z"/>'],aeon:['#d0479a','#7a1856','<circle cx="16" cy="14" r="7" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M12.500 14l2.500 2.500 4.500-5" fill="none" stroke="#fff" stroke-width="1.8"/>'],c109:['#4a4f5c','#15171c','<path d="M9 10h14v3a2 2 0 000 4v3H9v-3a2 2 0 000-4z"/>'],kinezo:['#19b0bd','#0a5a66','<path d="M9 19v-7h2v4h10v-4h2v7h-2v2h-2v-2h-6v2h-2v-2zm4-9h6v5h-6z"/>'],jaf:['#3d6fd8','#1b2f6e','<path d="M8 17l2-5h12l2 5v3H8z"/><circle cx="12" cy="20" r="2"/><circle cx="20" cy="20" r="2"/>'],epos:['#e0607a','#8a2038','<path d="M16 21s-7-4-7-9a3.6 3.6 0 017-1.500 3.600 3.600 0 017 1.500c0 5-7 9-7 9z"/>']};
 const ownIcon=k=>{const [c1,c2,g]=OWN_ICON[k]||['#777','#444',''];return `<svg class="ownIcon" viewBox="0 0 32 28" aria-hidden="true" focusable="false"><defs><linearGradient id="own-${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect x="1" y="2" width="30" height="24" rx="5" fill="url(#own-${k})"/><path d="M1 8c9 5 19-4 30 0V7a5 5 0 00-5-5H6a5 5 0 00-5 5z" fill="#fff" opacity=".16"/><g fill="#fff">${g}</g></svg>`};
 let owned=new Set((()=>{try{return JSON.parse(localStorage.getItem(OWN_MEMO)||'[]').filter(k=>OWN.some(o=>o.key===k))}catch(_){return []}})());
 const MEMO='cinelva-discount-prefs-v1';
 const memoRead=()=>{try{return JSON.parse(localStorage.getItem(MEMO)||'[]').filter(p=>prefectures.includes(p)).slice(0,5)}catch(_){return []}};
 const memoWrite=list=>{try{list.length?localStorage.setItem(MEMO,JSON.stringify(list)):localStorage.removeItem(MEMO)}catch(_){}};
 let selectedPrefs=[...new Set((params.get('discountPrefectures')||requestedPrefecture).split(',').filter(p=>prefectures.includes(p)))];
 if(!selectedPrefs.length&&!named)selectedPrefs=memoRead();
 /* First visit: show Tokyo prices instead of an empty page. Not saved until the visitor changes the choice. */
 let defaulted=false;
 if(!selectedPrefs.length&&!named){selectedPrefs=['東京都'];defaulted=true;}
 const monday=date=>{const day=new Date(date+'T00:00:00Z').getUTCDay();return D.addDays(date,-(day+6)%7);};
 host.innerHTML=`<h2>映画料金カレンダー</h2>
 <div class="discountControls">
  <div class="discountField"><span>都道府県（複数可）</span><button type="button" id="discountPrefOpen">都道府県を選択</button><span id="discountPrefSummary" class="discountMuted"></span><select id="discountPrefecture" hidden aria-hidden="true" tabindex="-1"><option value="">都道府県を選択</option>${prefectures.map(p=>`<option value="${p}">${p}</option>`).join('')}</select></div>
  <label class="discountField discountTimeField" for="discountTime">時間帯<select id="discountTime"><option value="day">昼間</option><option value="evening">夜間（20時以降）</option></select></label>
 </div>
 <input type="date" id="discountDate" hidden aria-hidden="true" tabindex="-1">
 <div id="discountTheater" class="discountMuted"></div>
 <div class="discountCalendarNav"><button type="button" id="discountPrev">前の2週間</button><span id="discountPeriod"></span><button type="button" id="discountNext">次の2週間</button></div>
 <button type="button" id="discountOwnSummary" class="discountOwnOpen" aria-haspopup="dialog" hidden>持っている会員・カードで比べる</button><dialog id="discountOwn" class="discountDetailDialog discountOwn" aria-labelledby="discountOwnTitle"><div class="discountDialogHead"><h3 id="discountOwnTitle">持っている会員・カード</h3><button type="button" id="discountOwnX">閉じる ×</button></div><div id="discountOwnImpact" class="discountOwnImpact" role="status"></div><div id="discountOwnCards" class="discountOwnCards"></div><div class="discountOwnActions"><button type="button" id="discountOwnClear">すべて外す</button><button type="button" id="discountOwnClose">この内容で比べる</button></div><p class="discountMuted">選んだ会員・カードの割引も含めた最安で、グラフと表を描き直します。選択は端末内にだけ保存し、送信しません。料金・条件は各社の公式発表にもとづく掲載時点の情報です。学生・シニアなど属性割引は未登録です。</p></dialog>
 <div id="discountHeat" class="discountHeat" aria-label="系列×日付の料金ヒートマップ"></div>
 <details id="discountDayDetails" class="discountDayDetails"><summary>日ごとの上位3系列を見る</summary>
 <div id="discountCalendar" class="discountCalendar" aria-label="県内の系列別・日別料金 上位3系列"></div></details>
 <div id="discountSummary" class="discountStatus" role="status" aria-live="polite">料金を読み込んでいます…</div>
 <div id="discountSortControl" class="discountSortControl" hidden><label for="discountSort">系列の並び順<select id="discountSort"><option value="public">登録不要料金（通常）</option><option value="conditional">会員・カード等の料金</option></select></label></div>
 <div id="discountResults" class="discountResults"></div>
 <dialog id="discountPrefDialog" class="discountDetailDialog" aria-labelledby="discountPrefTitle"><div class="discountDialogHead"><h3 id="discountPrefTitle">都道府県を選択</h3><button type="button" id="discountPrefClose">完了 ×</button></div><div class="discountPrefGrid">${prefectures.map(p=>`<label><input type="checkbox" data-pref-check="${p}"> ${p}</label>`).join('')}</div></dialog>
 <div id="discountTheaterPopup" class="discountTheaterPopup" popover="auto" aria-labelledby="discountTheaterTitle"><div class="discountDialogHead"><h3 id="discountTheaterTitle">対象映画館</h3><button type="button" id="discountTheaterClose">閉じる ×</button></div><div id="discountTheaterBody"></div></div>
 <dialog id="discountDetailDialog" class="discountDetailDialog" aria-labelledby="discountDetailTitle"><div class="discountDialogHead"><h3 id="discountDetailTitle">割引の内訳・条件</h3><button type="button" id="discountDialogClose" aria-label="閉じる">閉じる ×</button></div><div id="discountDialogBody"></div></dialog>
 <p id="discountCoverage" class="discountMuted"></p>
 <details><summary>料金と掲載範囲について</summary>
 <p class="discountMuted">公式一覧で所在地を確認した掲載系列・対象館の比較です。県内の全映画館・全割引を網羅するものではありません。未確認の料金や営業状況は推測しません。系列内でも店舗により料金や対象曜日が異なります。各系列の「割引の内訳・条件」で対象館を確認できます。</p>
 <p class="discountMuted">学生・シニア・ペア・個別クーポン・前売券・ポイント交換特典は比較対象外です。会員資格・対象カード・所属団体の契約・購入枠が必要な優待もあります。ベネポは支払いへの充当で、追加値引きには数えません。複数割引の加算はしていません。料金未確認は、その日の掲載対象館について確認済みの料金がない状態です。</p>
 <p class="discountMuted">レイトショーは対象の開始時刻に限ります。実際の上映作品・空席や、特別興行・特別席・特殊上映の追加料金は各館の公式情報で確認してください。確認から60日を過ぎた登録不要の料金は「前回確認」と表示し、120日を過ぎると使いません。会員・カード等の料金は60日を過ぎると使いません。</p>
 </details>`;
 const modalStyle=document.createElement('style');modalStyle.textContent=`
 #discounts .discountDetailDialog{box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(92vw,680px);max-width:680px;max-height:85dvh;overflow:auto;padding:20px;border:1px solid #777;border-radius:16px;background:#161616;color:#f6f6f6;box-shadow:0 20px 70px #000a;line-height:1.6;white-space:normal;overflow-wrap:anywhere;z-index:99999}
 #discounts .discountDetailDialog::backdrop{background:rgba(0,0,0,.76)}
 #discounts .discountDialogHead{display:flex;justify-content:space-between;align-items:center;gap:12px;position:sticky;top:-20px;padding:8px 0;background:#161616;z-index:1;border-bottom:1px solid #444}
 #discounts .discountDialogHead h3{margin:0;font-size:1.1rem}
 #discounts .discountDialogHead button,#discounts .discountDetailButton{cursor:pointer;border:1px solid #777;border-radius:8px;padding:8px 12px;background:#303030;color:#fff;font:inherit}
 #discounts .discountDetailButton{min-width:110px}
 #discounts .discountDetailDialog .discountWay{max-width:100%;min-width:0;overflow-wrap:anywhere}
 #discounts .discountPrefGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:12px 0}
 #discounts .discountPrefGrid label{font-size:15px;padding:8px 4px;min-width:0}
 #discounts #discountPrefOpen,#discounts .discountTheaterOpen{cursor:pointer;padding:8px 12px;border:1px solid #888;border-radius:8px;background:transparent;color:inherit;font:inherit}
 #discounts #discountTheaterBody ul{list-style:none;margin:8px 0;padding:0}
 #discounts #discountTheaterBody li{padding:8px 4px;border-bottom:1px solid #555}

 #discounts .discountTable{width:100%;border-collapse:separate;border-spacing:0 8px;table-layout:fixed}
 #discounts .discountTable caption{text-align:left;font-weight:700;padding:8px 4px}
 #discounts .discountTable thead th{font-size:12px;letter-spacing:.02em;text-align:left;padding:8px 12px;white-space:normal}
 #discounts .discountTable tbody tr{background:rgba(128,128,128,.075)}
 #discounts .discountTable tbody th,#discounts .discountTable tbody td{vertical-align:middle;padding:16px 12px;border-top:1px solid rgba(128,128,128,.22);border-bottom:1px solid rgba(128,128,128,.22)}
 #discounts .discountTable tbody th{border-left:1px solid rgba(128,128,128,.22);border-radius:12px 0 0 12px;text-align:left}
 #discounts .discountTable tbody td:last-child{border-right:1px solid rgba(128,128,128,.22);border-radius:0 12px 12px 0}
 #discounts .discountTable tbody th h3{font-size:15px;line-height:1.35;margin:0 0 8px}
 #discounts .discountTable .discountPrice{font-weight:700;font-size:20px;line-height:1.3;font-variant-numeric:tabular-nums}
 #discounts .discountTable .discountPrice small{display:block;font-size:12px;font-weight:500;line-height:1.45;margin-top:8px;overflow-wrap:anywhere}
 #discounts .discountTheaterList{font-size:12px;font-weight:400}
 #discounts .discountTable .discountDetailButton{width:100%;min-width:0;min-height:44px;font-size:13px}
 @media(max-width:599px){
  #discounts .discountTableScroll{overflow:visible}
  #discounts .discountTable{display:block;border-spacing:0;table-layout:auto}
  #discounts .discountTable caption{display:block;font-size:13px;padding:8px 0}
  #discounts .discountTable thead{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
  #discounts .discountTable tbody{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  #discounts .discountTable tbody tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 4px;overflow:hidden;border:1px solid rgba(128,128,128,.32);border-radius:12px;background:rgba(128,128,128,.07)}
  #discounts .discountTable tbody th{grid-column:1/-1;grid-row:1;min-width:0;border:0;border-radius:0;padding:8px 4px 8px 8px}
  #discounts .discountTable tbody td{display:block;min-width:0;border:0;border-radius:0;grid-row:2;padding:8px 4px;overflow-wrap:anywhere}
  #discounts .discountTable tbody td:nth-of-type(1){grid-column:1;border:0}
  #discounts .discountTable tbody td:nth-of-type(1)::before{content:'登録不要'}
  #discounts .discountTable tbody td:nth-of-type(2){grid-column:2}#discounts .discountTable tbody td:nth-of-type(2)::before{content:'会員・カード等'}
  #discounts .discountTable tbody td:nth-of-type(1)::before,#discounts .discountTable tbody td:nth-of-type(2)::before{display:block;font-size:12px;font-weight:600;opacity:.75;margin-bottom:8px}
  #discounts .discountTable tbody td:last-child{grid-column:1/-1;grid-row:3;border:0;border-top:1px solid rgba(128,128,128,.2);border-radius:0;padding:8px 12px}
  #discounts .discountTable .discountDetailButton{width:100%;min-height:44px;font-size:13px}
  #discounts .discountTable tbody th h3{font-size:15px;line-height:1.4}#discounts .discountTable .discountPrice{font-size:16px;line-height:1.4;white-space:normal}#discounts .discountPriceValue{display:block;white-space:nowrap}#discounts .discountTable .discountPrice small{font-size:12px;line-height:1.45}#discounts .discountTheaterOpen{min-height:44px;font-size:12px}
 }

 @media(max-width:599px){#discounts .discountDetailDialog{width:94vw;max-height:86dvh;padding:16px}#discounts .discountDialogHead{top:-14px}#discounts .discountDetailDialog p,#discounts .discountDetailDialog li{font-size:15px;line-height:1.65}}
 `;

 host.append(modalStyle);
 const dialog=host.querySelector('#discountDetailDialog'),dialogBody=host.querySelector('#discountDialogBody');
 let activeRows=[],returnFocus=null;
 function closeDialog(){dialog.close();returnFocus?.focus();returnFocus=null;}
 dialog.querySelector('#discountDialogClose').addEventListener('click',closeDialog);
 dialog.addEventListener('click',e=>{if(e.target===dialog)closeDialog();});
 dialog.addEventListener('close',()=>{returnFocus?.focus();returnFocus=null;});
 const prefDialog=host.querySelector('#discountPrefDialog'),theaterPopup=host.querySelector('#discountTheaterPopup');
 host.querySelector('#discountPrefOpen').addEventListener('click',()=>prefDialog.showModal());
 host.querySelector('#discountPrefClose').addEventListener('click',()=>prefDialog.close());
 host.querySelector('#discountTheaterClose').addEventListener('click',()=>theaterPopup.hidePopover());
 prefDialog.addEventListener('change',e=>{if(!e.target.matches('[data-pref-check]'))return;const p=e.target.dataset.prefCheck;selectedPrefs=e.target.checked?[...selectedPrefs,p]:selectedPrefs.filter(x=>x!==p);selectedPrefs=prefectures.filter(x=>selectedPrefs.includes(x));prefInput.value=selectedPrefs[0]||'';updateUrl();render();});
 function refreshPrefs(){host.querySelector('#discountPrefSummary').textContent=selectedPrefs.length?selectedPrefs.join('・'):'未選択';host.querySelector('#discountPrefOpen').textContent=selectedPrefs.length?selectedPrefs.slice(0,2).join('・')+(selectedPrefs.length>2?` 他${selectedPrefs.length-2}`:''):'都道府県を選択';host.querySelectorAll('[data-pref-check]').forEach(el=>{el.checked=selectedPrefs.includes(el.dataset.prefCheck);});}
 const timeInput=host.querySelector('#discountTime'),sortInput=host.querySelector('#discountSort'),dateInput=host.querySelector('#discountDate'),prefInput=host.querySelector('#discountPrefecture'),results=host.querySelector('#discountResults'),summary=host.querySelector('#discountSummary');
 const today=D.today(),lastDate=D.addDays(today,60);
 const requestedDate=params.get('discountDate')||'';
 let selectedDate=D.addDays(requestedDate,0)&&requestedDate>=today&&requestedDate<=lastDate?requestedDate:today;
 dateInput.min=today;dateInput.max=lastDate;dateInput.value=selectedDate;
 let calendarStart=monday(selectedDate>D.addDays(today,47)?D.addDays(today,47):selectedDate);
 timeInput.value=params.get('discountTime')==='evening'?'evening':'day';
 sortInput.value=params.get('discountSort')==='conditional'?'conditional':'public';
 function updateUrl(){
  defaulted=false;
  const p=new URLSearchParams(location.search);p.delete('discountChain');
  if(selectedPrefs.length)p.set('discountPrefectures',selectedPrefs.join(','));else p.delete('discountPrefectures');
  if(selectedPrefs.length)p.set('discountPrefecture',selectedPrefs[0]);else p.delete('discountPrefecture');
  if(selectedDate)p.set('discountDate',selectedDate);else p.delete('discountDate');
  memoWrite(selectedPrefs);
  p.set('discountTime',timeInput.value);
  if(sortInput.value==='conditional')p.set('discountSort','conditional');else p.delete('discountSort');
  history.replaceState(null,'',location.pathname+(p.toString()?'?'+p:'')+location.hash);
 }
 const tablePrice=o=>o?`<span class="discountPriceValue">${money(o.price)}</span>${o.maxPrice&&o.maxPrice!==o.price?`<small>〜${money(o.maxPrice)}</small>`:''}${o.lastKnown?'<small>前回確認</small>':''}`:'未掲載';
 function method(o){const groups=new Map(),normalize=s=>String(s||'').normalize('NFKC').replace(/[\s・･ー−–—-]/g,'').toLowerCase();for(const row of Array.isArray(o.theaterPrices)?o.theaterPrices:[]){const theaters=Array.isArray(row.theaters)?row.theaters.filter(t=>o.applicableTheaters.some(name=>normalize(name).includes(normalize(t)))):[],href=official(row.sourceUrl);if(!href||!theaters.length)continue;if(!groups.has(href))groups.set(href,[]);groups.get(href).push(...theaters);}const theaterSources=groups.size?`<details class="discountTheaterSources"><summary>劇場別の公式料金表（${o.applicableTheaters.length}館）</summary><ul>${[...groups].map(([href,theaters])=>`<li>${theaters.map(esc).join('・')} <a href="${href}" target="_blank" rel="noopener noreferrer">公式料金表</a></li>`).join('')}</ul></details>`:'';return `<section class="discountWay"><h4>${esc(o.label)} · ${price(o)}</h4><table class="discountOfferFacts"><tbody><tr><th scope="row">料金</th><td>${price(o)}</td></tr><tr><th scope="row">割引条件・適用時間</th><td>${esc(labels[o.access]||'条件あり')}<br>${esc(o.condition)}</td></tr><tr><th scope="row">会費・注意事項</th><td>${esc(o.feeText)}</td></tr><tr><th scope="row">対象映画館</th><td>${o.applicableTheaters.map(esc).join('・')}</td></tr></tbody></table>${theaterSources}<ol class="discountSteps">${o.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol><div class="discountLinks">${official(o.sourceUrl)?`<a href="${official(o.sourceUrl)}" target="_blank" rel="noopener noreferrer">公式で条件・購入手順を確認</a>`:''}${official(o.feeSourceUrl)?`<a href="${official(o.feeSourceUrl)}" target="_blank" rel="noopener noreferrer">会費・ポイントの公式情報</a>`:''}</div><p class="discountMuted">条件確認日：${esc(o.verifiedAt)}</p>${o.lastKnown?'<p class="discountMuted">前回確認の料金です。来館前に公式料金を確認してください。</p>':''}</section>`;}
 const WHEN_DAYS='日月火水木金土';
 const whenText=w=>!w?'':w.kind==='weekday'?(w.days||[]).map(d=>WHEN_DAYS[d]).join('・')+'曜':w.kind==='monthday'?'毎月'+(w.days||[]).join('・')+'日':w.kind==='aeonThanks'?'お客さま感謝デー':'いつでも';
 function ownGroupInfo(g){
   const list=[];for(const c of data.chains)for(const o of c.offers)if(o.access!=='public'&&g.ids.includes(o.id))list.push({chain:shortNames[c.id]||c.name||c.id,o});
   list.sort((a,b)=>a.o.price-b.o.price||a.chain.localeCompare(b.chain,'ja'));
   const seen=new Set(),top=[];for(const x of list){const k=x.chain+x.o.label;if(!seen.has(k)){seen.add(k);top.push(x)}}
   const chains=[...new Set(list.map(x=>x.chain))],verified=list.map(x=>x.o.verifiedAt).filter(Boolean).sort().pop();
   return {top:top.slice(0,2),chains,verified,count:list.length};
 }
 let ownCardsBuilt=false;
 function buildOwnCards(){
   if(ownCardsBuilt||!data)return;ownCardsBuilt=true;
   host.querySelector('#discountOwnCards').innerHTML=OWN.map(g=>{const i=ownGroupInfo(g);if(!i.count)return '';const lines=i.top.map(x=>`<span>${esc(x.chain)} ${esc(whenText(x.o.when))} <b>${x.o.price.toLocaleString('ja-JP')}円</b></span>`).join('');return `<label class="ownCard"><input type="checkbox" data-own="${g.key}"${owned.has(g.key)?' checked':''}><span class="ownCardBody">${ownIcon(g.key)}<strong>${esc(g.label)}</strong>${lines}<small>${i.chains.length>i.top.length?`ほか${i.chains.length-i.top.length}系列でも対象・`:''}${i.verified?'確認 '+esc(i.verified.slice(0,10)):''}</small></span></label>`}).join('');
 }
 const ownsOffer=o=>OWN.some(g=>owned.has(g.key)&&g.ids.includes(o.id));
 const youbi=date=>'日月火水木金土'[new Date(date+'T00:00:00Z').getUTCDay()];
 const futureDatesOf=stats=>[...stats.keys()];
 function dayStats(days,options){
  const out=new Map();
  for(const d of days)if(d.date>=today)out.set(d.date,D.regionalGuide(data,{...options,date:d.date}));
  return out;
 }
 const basisOffer=(c,mode)=>mode==='own'?c.available.find(o=>o.access==='public'||ownsOffer(o))||null:(mode==='conditional'?c.conditionalBest:c.publicBest)||null;
 const chainLabel=(id,name)=>shortNames[id]||name;
 /* One section: verdict, daily trend, then the chain x date matrix. */
 function heatSectionHtml(days,options,conditional){
  const stats=dayStats(days,options),mode=owned.size?'own':conditional?'conditional':'public';
  const cells=new Map(),meta=new Map(),dayMin=new Map(),pubMin=new Map(),conMin=new Map();
  for(const [date,rows] of stats){
   for(const c of rows){
    meta.set(c.id,c.name);
    const o=basisOffer(c,mode);cells.set(c.id+'|'+date,o&&Number.isFinite(o.price)?{price:o.price,offer:o,row:c}:null);
    for(const [m,k] of [[pubMin,c.publicBest],[conMin,mode==='own'?basisOffer(c,'own'):c.conditionalBest]]){if(k&&Number.isFinite(k.price)&&(!m.has(date)||k.price<m.get(date)))m.set(date,k.price)}
   }
   const prices=rows.map(c=>cells.get(c.id+'|'+date)?.price).filter(Number.isFinite);
   if(prices.length){const v=Math.min(...prices);dayMin.set(date,{price:v,chains:rows.filter(c=>cells.get(c.id+'|'+date)?.price===v).map(c=>chainLabel(c.id,c.name))})}
  }
  host._heat={stats,cells,mode};
  host._ownImpact=null;
  if(mode==='own'){const better=futureDatesOf(stats).filter(d=>conMin.has(d)&&pubMin.has(d)&&conMin.get(d)<pubMin.get(d));const bestOwn=[...conMin.entries()].sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0]))[0],bestPub=pubMin.size?Math.min(...pubMin.values()):null;host._ownImpact={days:better.length,total:conMin.size,bestOwn,bestPub};}
  const futureDates=[...stats.keys()];
  const all=[...cells.values()].filter(Boolean).map(v=>v.price);
  if(!all.length)return '<p class="discountMuted">この期間は料金を確認できた系列がまだありません。</p>';
  const lo=Math.min(...all),hi=Math.max(...all);
  const modeLabel=mode==='own'?'あなたの会員・カードでの最安':mode==='conditional'?'会員・カード等の最安':'登録不要の最安';
  /* 1. verdict */
  const todayMin=dayMin.get(today),bestDate=[...dayMin.entries()].sort((a,b)=>a[1].price-b[1].price||a[0].localeCompare(b[0]))[0];
  const names=d=>d.chains.slice(0,2).join('・')+(d.chains.length>2?` ほか${d.chains.length-2}`:'');
  const verdict=`<div class="discountVerdict" role="group" aria-label="料金の結論"><div><small>今日 ${dayLabel(today)}</small>${todayMin?`<b>${money(todayMin.price)}</b><span>${esc(names(todayMin))}</span>`:'<b>料金未確認</b>'}</div><div class="discountVerdictBest"><small>期間内の最安日</small><b>${money(bestDate[1].price)}</b><span>${dayLabel(bestDate[0])}・${esc(names(bestDate[1]))}</span></div></div><p class="discountBasisNote">${esc(modeLabel)}で表示しています。</p>`;
  /* 2. discount-day tags: many chains drop below their own usual price on the same date */
  const chainMax=new Map();for(const [k,v] of cells)if(v){const id=k.split('|')[0];chainMax.set(id,Math.max(chainMax.get(id)||0,v.price))}
  const tags=new Map();
  for(const date of futureDates){
   const hits=[...meta.keys()].map(id=>cells.get(id+'|'+date)).filter(v=>v&&v.price<chainMax.get(v.row.id)&&['weekday','monthday','aeonThanks'].includes(v.offer.when?.kind));
   if(hits.length>=Math.max(2,Math.ceil(meta.size/3))){const k=hits[0].offer.when.kind;tags.set(date,k==='weekday'?youbi(date)+'割':k==='monthday'?Number(date.slice(8))+'日割':'割引')}
  }
  /* trend chart */
  const pts=futureDates.map(d=>({date:d,pub:pubMin.get(d),con:conMin.get(d)}));
  let trend='';
  const tv=pts.flatMap(p=>[p.pub,p.con]).filter(Number.isFinite);
  if(pts.length>=2&&tv.length){
   const W=336,H=104,L=34,B=22,T=8,top=Math.ceil(Math.max(...tv)/500)*500,slot=(W-L)/pts.length,y=v=>T+(H-T-B)*(1-v/top),x=d=>L+slot*(pts.findIndex(q=>q.date===d)+.5),pm=Math.min(...pts.map(p=>p.pub).filter(Number.isFinite));
   const grid=[0,top/2,top].map(v=>`<line x1="${L}" x2="${W}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="trendGrid"/><text x="${L-4}" y="${(y(v)+3).toFixed(1)}" text-anchor="end" class="trendAxis">${v.toLocaleString('ja-JP')}</text>`).join('');
   const bars=pts.filter(p=>Number.isFinite(p.pub)).map(p=>`<rect x="${(x(p.date)-slot*.34).toFixed(1)}" y="${y(p.pub).toFixed(1)}" width="${(slot*.68).toFixed(1)}" height="${(y(0)-y(p.pub)).toFixed(1)}" rx="2" class="trendBar${p.pub===pm?' trendLow':''}"><title>${dayLabel(p.date)} 登録不要 ${money(p.pub)}</title></rect>`).join('');
   const con=pts.filter(p=>Number.isFinite(p.con)),line=con.length>1?`<polyline class="trendLine" points="${con.map(p=>x(p.date).toFixed(1)+','+y(p.con).toFixed(1)).join(' ')}"/>`:'',dots=con.map(p=>`<circle class="trendDot" cx="${x(p.date).toFixed(1)}" cy="${y(p.con).toFixed(1)}" r="2.6"><title>${dayLabel(p.date)} ${mode==='own'?'あなたの最安':'会員・カード等'} ${money(p.con)}</title></circle>`).join('');
   const labels=pts.map(d=>(d.date===pts[0].date||Number(d.date.slice(8))===1||youbi(d.date)==='月')?`<text x="${x(d.date).toFixed(1)}" y="${H-6}" text-anchor="middle" class="trendAxis">${Number(d.date.slice(5,7))}/${Number(d.date.slice(8))}</text>`:'').join('');
   trend=`<figure class="discountTrend"><figcaption><b>日ごとの最安料金</b><span class="heatLegend trendLegend"><span><i></i>棒：登録不要の最安</span><span><i class="line"></i>折れ線：${mode==='own'?'あなたの最安':'会員・カード等の最安'}</span></span></figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="今日から2週間の最安料金の推移。登録不要は棒、${mode==='own'?'あなたの会員・カードでの最安':'会員・カード等'}は折れ線">${grid}${bars}${line}${dots}${labels}</svg></figure>`;
  }
  /* 3/4. matrix with tappable cells and discount-day tags */
  const chainMin=id=>Math.min(...futureDates.map(d=>cells.get(id+'|'+d)?.price).filter(Number.isFinite),Infinity);
  const ids=[...meta.keys()].sort((a,b)=>chainMin(a)-chainMin(b)||chainLabel(a,meta.get(a)).localeCompare(chainLabel(b,meta.get(b)),'ja'));
  const cellHtml=(id,d)=>{
   if(d.date<today)return '<span class="heatCell heatPast" aria-hidden="true"></span>';
   const c=cells.get(id+'|'+d.date);
   if(!c)return `<span class="heatCell heatNone" title="${esc(meta.get(id))} ${dayLabel(d.date)} 料金未確認">－</span>`;
   const t=hi===lo?1:(hi-c.price)/(hi-lo);
   return `<button type="button" class="heatCell${c.offer.lastKnown?' heatLastKnown':''}${c.price===lo?' heatLowest':''}${d.date===selectedDate?' heatSelected':''}" data-heat-cell="${esc(id)}|${d.date}" style="--t:${t.toFixed(2)};background-color:rgba(215,173,62,${(.16+t*.84).toFixed(2)})!important;${t>.5?'color:#17130a!important;':''}" aria-label="${esc(meta.get(id))} ${dayLabel(d.date)} ${money(c.price)}${c.offer.lastKnown?'（前回確認）':''}。タップで内訳">${c.price.toLocaleString('ja-JP')}</button>`;
  };
  const weekHtml=week=>{
   const head=week.map(d=>`<button type="button" class="heatHead${d.date===selectedDate?' heatSelected':''}" data-heat-date="${d.date}" ${d.date<today?'disabled':''} aria-label="${esc(dayLabel(d.date))}を選ぶ">${Number(d.date.slice(8))}<small>${youbi(d.date)}</small>${tags.has(d.date)?`<em class="heatTag">${esc(tags.get(d.date))}</em>`:''}</button>`).join('');
   const body=ids.map(id=>`<div class="heatRow"><button type="button" class="heatName" data-theater-chain="${esc(id)}" title="${esc(meta.get(id))}の対象映画館を見る" aria-label="${esc(meta.get(id))}の対象映画館を見る">${esc(chainLabel(id,meta.get(id)))}</button>${week.map(d=>cellHtml(id,d)).join('')}</div>`).join('');
   return `<div class="heatWeek" style="--cols:${week.length}"><div class="heatRow heatHeadRow"><span class="heatName"></span>${head}</div>${body}</div>`;
  };
  return verdict+trend+`<div class="heatTitle"><b>${esc(modeLabel)}（円）</b><span class="heatLegend"><i></i>安い<i class="hot"></i>高い<i class="none"></i>未確認</span></div>${[...cells.values()].some(c=>c?.offer.lastKnown)?'<p class="heatLastKnownNote">点線の下線は、確認から60日を過ぎた「前回確認」の料金です。</p>':''}`+'<div class="heatScroll" tabindex="0" role="region" aria-label="系列×日付の料金表（横にスクロールできます）">'+weekHtml(days)+'</div>';
 }
 let announced=null;
 function announce(){if(defaulted)return;/* the unsaved first-visit default must not filter the theater directory */const key=selectedPrefs.join(',');if(key===announced)return;const initial=announced===null;announced=key;window.dispatchEvent(new CustomEvent('cinelva:discount-prefectures',{detail:{prefectures:selectedPrefs.slice(),initial}}))}
 function render(){
  if(!data)return;
  if(!D.addDays(selectedDate,0)||selectedDate<today||selectedDate>lastDate){summary.textContent='今日以降の有効な鑑賞日を選択してください。';results.innerHTML='';return;}
  refreshPrefs();
  const options={date:selectedDate,prefectures:selectedPrefs,evening:timeInput.value==='evening'},guideRows=selectedPrefs.length?D.regionalGuide(data,options):[],sortPrice=c=>(sortInput.value==='conditional'?c.conditionalBest:c.publicBest)?.price??Infinity,rows=guideRows.slice().sort((a,b)=>(Number.isFinite(sortPrice(a))===Number.isFinite(sortPrice(b))?0:Number.isFinite(sortPrice(a))?-1:1)||sortPrice(a)-sortPrice(b)||b.theaters.length-a.theaters.length||a.name.localeCompare(b.name,'ja')),days=selectedPrefs.length?D.regionalCalendar(data,{...options,date:calendarStart}):[];
  activeRows=rows;
  host.querySelector('#discountSortControl').hidden=!selectedPrefs.length;
  host.querySelector('#discountTheater').textContent=named&&selectedPrefs.length?`選択元：${named}。選択した都道府県の掲載系列を比較しています。`:'';
  host.querySelector('.discountCalendarNav').hidden=!selectedPrefs.length;
  host.querySelector('#discountPeriod').textContent=days.length?`${dayLabel(days[0].date)}〜${dayLabel(days[days.length-1].date)}`:'';
  host.querySelector('#discountPrev').disabled=calendarStart<=monday(today);host.querySelector('#discountNext').disabled=calendarStart>=monday(D.addDays(today,47));
  const publishedPublicPrices=days.filter(d=>d.publicPrice!==null).map(d=>d.publicPrice),calendarMin=publishedPublicPrices.length?Math.min(...publishedPublicPrices):null;
  const renderDay=d=>{const top=d.publicTop3||[],publicLabel=top.length?top.map((o,i)=>`${i+1}位 ${shortNames[o.id]||o.name} 掲載${o.regionalTheaterCount}館のうち${o.theaterCount}館で適用 ${money(o.price)}`).join('、'):'料金未確認',ranks=top.map((o,i)=>`<span title="${esc(o.name)} 掲載${o.regionalTheaterCount}館のうち${o.theaterCount}館で適用 ${money(o.price)}"><em>${i+1}</em><strong>${chainBadge(o.id,o.name)}</strong><small>対象${o.theaterCount}館</small><b>${money(o.price)}</b></span>`).join('');return `<button type="button" class="discountDay${d.date<today?' discountPast':''}${d.publicPrice!==null&&d.publicPrice===calendarMin?' discountLowest':''}" data-discount-date="${d.date}" ${d.date<today?'disabled':''} aria-pressed="${d.date===selectedDate}" aria-label="${esc(dayLabel(d.date))}${d.publicPrice!==null&&d.publicPrice===calendarMin?' 登録不要最安':''} 登録不要上位 ${esc(publicLabel)} 条件付き最安 ${d.conditionalPrice===null?'料金未確認':money(d.conditionalPrice)+' '+d.conditionalChains.map(c=>c.name).join('・')}"><span class="discountDayDate">${Number(d.date.slice(5,7))}/${Number(d.date.slice(8))}<small>${dayLabel(d.date).slice(dayLabel(d.date).indexOf('（'))}</small></span>${d.date<today?'<small class="discountPastLabel">過去日・料金確認対象外</small>':''}${d.publicPrice!==null&&d.publicPrice===calendarMin?'<em class="discountLowestBadge">最安</em>':''}<small class="discountPublicLabel">最安3系列（登録不要）</small><span class="discountCalendarRanks">${ranks||'<span class="discountCalendarUnconfirmed">料金未確認</span>'}</span><span class="discountConditional"><small>会員・カード等</small><b>${d.conditionalPrice===null?'料金未確認':money(d.conditionalPrice)}</b><small class="discountWinner">${esc(winnerText(d.conditionalChains))}</small></span></button>`;};
  const weekLabel=(start)=>{
   const current=monday(today);
   if(start===current)return '今週';
   if(start===D.addDays(current,7))return '翌週';
   return dayLabel(start)+'から';
  };
  const heat=host.querySelector('#discountHeat');
  heat.innerHTML=days.length?heatSectionHtml(days,options,sortInput.value==='conditional'):'';
  {const sm=host.querySelector('#discountOwnSummary');sm.innerHTML='<span class="ownSummaryText">'+(owned.size?`持っている会員・カードで比べる（${owned.size}件選択中）`:'持っている会員・カードで比べる')+'</span>'+(owned.size?'<span class="ownIcons">'+OWN.filter(g=>owned.has(g.key)).map(g=>`<span class="ownIconWrap" title="${esc(g.label)}">${ownIcon(g.key)}</span>`).join('')+'</span>':'');}
  announce();
  buildOwnCards();
  {const imp=host._ownImpact,box=host.querySelector('#discountOwnImpact');box.textContent=imp&&imp.bestOwn?`この条件だと、期間内の最安は ${money(imp.bestOwn[1])}（${dayLabel(imp.bestOwn[0])}）。${imp.total}日のうち ${imp.days}日で、登録不要より安くなります。`+(Number.isFinite(imp.bestPub)&&imp.bestPub>imp.bestOwn[1]?`登録不要の最安より ${money(imp.bestPub-imp.bestOwn[1])} お得です。`:''):owned.size?'選んだ会員・カードで使える割引は、この期間・地域では見つかりませんでした。':'持っているものを選ぶと、ここに節約額の目安が出ます。'}
  {const sc=host.querySelector('.heatScroll'),first=sc&&sc.querySelector('.heatHead:not([disabled])');if(sc&&first)sc.scrollLeft=Math.max(0,first.getBoundingClientRect().left-sc.getBoundingClientRect().left+sc.scrollLeft-(sc.querySelector('.heatName')?.offsetWidth||0)-3)}
  host.querySelector('#discountOwnSummary').hidden=!selectedPrefs.length;
  host.querySelector('#discountCalendar').innerHTML=days.length?[days.slice(0,7),days.slice(7)].map(week=>
   `<section class="discountWeek"><h3>${weekLabel(week[0].date)}</h3>${week.map(renderDay).join('')}</section>`
  ).join(''):'';
  // Measure the actual Japanese labels and prices, then give all 14 dates the
  // same height. Recalculate when the viewport changes (320px iPhone layout).
  const equalizeDiscountDays=()=>{
   const cards=Array.from(host.querySelectorAll('#discountCalendar .discountDay:not(.discountPast)'));
   for(const card of cards)card.style.height='auto';
   const height=Math.max(0,...cards.map(card=>Math.ceil(card.scrollHeight)+2));
   for(const card of cards)card.style.height=height+'px';
  };
  host._equalizeDiscountDays=equalizeDiscountDays;
  if(!host._discountResizeBound){
   const scheduleEqualize=()=>window.requestAnimationFrame(()=>host._equalizeDiscountDays?.());
   window.addEventListener('resize',scheduleEqualize,{passive:true});
   window.addEventListener('orientationchange',scheduleEqualize,{passive:true});
   const calendar=host.querySelector('#discountCalendar');
   let lastCalendarWidth=calendar?.getBoundingClientRect().width||0;
   if(calendar&&window.ResizeObserver){
    let observerFrame=0;
    host._discountResizeObserver=new ResizeObserver(entries=>{
     const width=entries[0]?.contentRect?.width??calendar.getBoundingClientRect().width;
     if(observerFrame||Math.abs(width-lastCalendarWidth)<=0.5)return;
     observerFrame=window.requestAnimationFrame(()=>{observerFrame=0;lastCalendarWidth=calendar.getBoundingClientRect().width;host._equalizeDiscountDays?.();});
    });
    host._discountResizeObserver.observe(calendar);
   }
   host._discountResizeBound=true;
  }
  equalizeDiscountDays();
  const visiblePrices=rows.map(sortPrice).filter(Number.isFinite),lowest=visiblePrices.length?Math.min(...visiblePrices):undefined;
  summary.textContent=!selectedPrefs.length?'都道府県を選ぶと、選択地域の系列を横断して比較できます。':`${selectedPrefs.join('・')} · ${dayLabel(selectedDate)} · ${timeInput.value==='evening'?'夜間':'昼間'} · ${rows.length}系列`;
  results.innerHTML=!selectedPrefs.length?'':rows.length?`<div class="discountTableScroll"><table class="discountTable"><caption class="discountVisuallyHidden">${esc(selectedPrefs.join('・'))} · ${dayLabel(selectedDate)}</caption><thead><tr><th scope="col">系列</th><th scope="col">登録不要</th><th scope="col">会員・カード等</th><th scope="col">割引の内訳・条件</th></tr></thead><tbody>${rows.map(c=>`<tr data-chain="${esc(c.id)}"${sortPrice(c)===lowest&&lowest!==undefined?' class="discountLowestPrice"':''}${Number.isFinite(sortPrice(c))?` data-price="${sortPrice(c)}"`:''}><th scope="row"><h3>${esc(c.name)}</h3>${sortPrice(c)===lowest&&lowest!==undefined?'<small class="discountPriceBadge">最安</small>':''}${Number.isFinite(sortPrice(c))&&lowest!==undefined&&sortPrice(c)>lowest?`<small class="discountGap">最安より+${money(sortPrice(c)-lowest)}</small>`:''}<button type="button" class="discountTheaterOpen" data-theater-chain="${esc(c.id)}">${c.theaters.length}館</button></th><td class="discountPrice">${tablePrice(c.publicBest)}${c.publicBest?`<small${c.publicBest.label==='一般通常料金'?' class="plain"':''}>${esc(c.publicBest.label)}</small>`:''}</td><td class="discountPrice">${tablePrice(c.conditionalBest)}${c.conditionalBest?`<small>${esc(c.conditionalBest.label)}</small>`:''}</td><td><button type="button" class="discountDetailButton" data-discount-chain="${esc(c.id)}" aria-label="${esc(c.name)}の割引の内訳・条件を開く">内訳・条件（${c.available.length}件）</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="discountError">この日の比較に使える所在地・割引情報は再確認待ちです。最新条件は公式情報をご確認ください。</p>';
  host.querySelector('#discountCoverage').textContent=selectedPrefs.length?`${selectedPrefs.join('・')}の掲載${rows.length}系列・${rows.reduce((n,c)=>n+c.theaters.length,0)}館の所在地と、確認済みの割引を比較しています。未掲載・料金未確認の系列や映画館もあります。日付をタップすると系列ごとの内訳を確認できます。`:'';
 }
 function valid(next){
  const strings=a=>Array.isArray(a)&&a.every(s=>typeof s==='string'&&s.normalize('NFKC').replace(/[\s・･ー−–—-]/g,''));
  return next?.version===1&&next.nationalGuideVersion===1&&next.regionalGuideVersion===1&&Array.isArray(next.chains)&&next.chains.length&&next.chains.every(c=>c&&typeof c.id==='string'&&typeof c.name==='string'&&Array.isArray(c.offers)&&c.offers.every(o=>o&&o.access!=='intro'&&o.repeatability==='recurring'&&Number.isInteger(o.price)&&o.price>0&&typeof o.label==='string'&&typeof o.condition==='string'&&typeof o.feeText==='string'&&strings(o.steps)&&(o.excludedTheaters===undefined||strings(o.excludedTheaters))&&(o.includedTheaters===undefined||strings(o.includedTheaters)&&o.includedTheaters.length)))&&Array.isArray(next.regionalCoverage)&&next.regionalCoverage.length&&next.regionalCoverage.every(r=>r&&prefectures.includes(r.prefecture)&&next.chains.some(c=>c.id===r.chain)&&strings(r.theaters)&&r.theaters.length&&typeof r.verifiedAt==='string'&&official(r.sourceUrl));
 }
 async function load(){
  data=null;results.innerHTML='';summary.textContent='料金を読み込んでいます…';
  try{
   const next=await (typeof globalThis.cinelvaSharedJson==='function'?globalThis.cinelvaSharedJson('/data/cinema_discounts.json'):fetch('/data/cinema_discounts.json?v=20261213-night',{cache:'no-cache'}).then(r=>r.ok?r.json():null));if(!next)throw Error('unavailable');if(!valid(next))throw Error('invalid');data=next;
   if(!prefectures.includes(requestedPrefecture)&&named){const norm=s=>s.normalize('NFKC').replace(/[\s・･ー−–—-]/g,'').toLowerCase();const r=data.regionalCoverage.find(r=>r.theaters.some(t=>norm(t)===norm(named)));requestedPrefecture=r?.prefecture||'';}
   if(!selectedPrefs.length&&prefectures.includes(requestedPrefecture))selectedPrefs=[requestedPrefecture];prefInput.value=selectedPrefs[0]||'';host.dataset.drawn='';render();
  }catch(_){data=null;host.dataset.drawn='';results.innerHTML='';summary.innerHTML='<div class="discountError">料金を読み込めませんでした。<button type="button" id="discountRetry">再読み込み</button></div>';}
 }
 timeInput.addEventListener('change',()=>{updateUrl();render();});
 sortInput.addEventListener('change',()=>{updateUrl();render();});
 dateInput.addEventListener('change',()=>{selectedDate=dateInput.value;if(D.addDays(selectedDate,0)&&selectedDate>=today)calendarStart=monday(selectedDate>D.addDays(today,47)?D.addDays(today,47):selectedDate);updateUrl();render();});
 window.addEventListener('cinelva:near-prefecture',e=>{const p=e.detail&&e.detail.prefecture;if(!prefectures.includes(p))return;selectedPrefs=[p];requestedPrefecture=p;prefInput.value=p;updateUrl();render();});
 prefInput.addEventListener('change',()=>{selectedPrefs=prefInput.value?[prefInput.value]:[];requestedPrefecture=prefInput.value;updateUrl();render();});
 host.addEventListener('click',e=>{const own=e.target.closest('[data-own]');if(e.target.closest('#discountOwnSummary')){host.querySelector('#discountOwn').showModal();return;}if(e.target.closest('#discountOwnClose')||e.target.closest('#discountOwnX')||e.target.id==='discountOwn'){host.querySelector('#discountOwn').close();return;}if(e.target.closest('#discountOwnClear')){owned.clear();host.querySelectorAll('[data-own]').forEach(i=>{i.checked=false});try{localStorage.removeItem(OWN_MEMO)}catch(_){}render();return;}if(own){own.checked?owned.add(own.dataset.own):owned.delete(own.dataset.own);try{owned.size?localStorage.setItem(OWN_MEMO,JSON.stringify([...owned])):localStorage.removeItem(OWN_MEMO)}catch(_){}render();return;}const heatCell=e.target.closest('[data-heat-cell]');if(heatCell){const [cid,cdate]=heatCell.dataset.heatCell.split('|'),hc=host._heat?.cells.get(heatCell.dataset.heatCell);if(hc){returnFocus=heatCell;dialog.querySelector('#discountDetailTitle').textContent=hc.row.name+'・'+dayLabel(cdate);dialogBody.innerHTML='<p class="discountMuted">'+esc(hc.row.note||'')+'</p>'+method(hc.offer)+(hc.row.available.length>1?'<details><summary>この日のほかの割引（'+(hc.row.available.length-1)+'件）</summary>'+hc.row.available.filter(o=>o!==hc.offer).map(method).join('')+'</details>':'')+'<p class="discountMuted">県内の掲載対象館：'+hc.row.theaters.map(esc).join('・')+'</p>';dialog.showModal();}return;}const heatDay=e.target.closest('[data-heat-date]');if(heatDay){host.querySelector('.discountDay[data-discount-date="'+heatDay.dataset.heatDate+'"]')?.click();return;}const theater=e.target.closest('[data-theater-chain]');if(theater){const c=activeRows.find(c=>c.id===theater.dataset.theaterChain);if(c){host.querySelector('#discountTheaterTitle').textContent=c.name+' の対象映画館';host.querySelector('#discountTheaterBody').innerHTML='<table class="discountOfferFacts"><thead><tr><th scope="col">対象映画館</th></tr></thead><tbody>'+c.theaters.map(t=>'<tr><td><a href="theaters.html?search='+encodeURIComponent(t.replace(/^.*?：/,''))+'">'+esc(t)+'</a></td></tr>').join('')+'</tbody></table>';theaterPopup.showPopover();const r=theater.getBoundingClientRect(),p=theaterPopup.getBoundingClientRect();theaterPopup.style.left=Math.max(8,Math.min(innerWidth-p.width-8,r.left))+'px';theaterPopup.style.top=Math.max(8,Math.min(innerHeight-p.height-8,r.bottom+6))+'px';}return;}const detail=e.target.closest('[data-discount-chain]');if(detail){const c=activeRows.find(c=>c.id===detail.dataset.discountChain);if(c){returnFocus=detail;dialog.querySelector('#discountDetailTitle').textContent=c.name+' の割引・利用条件';dialogBody.innerHTML='<p class="discountMuted">'+esc(c.note)+'</p>'+(c.available.length?c.available.map(method).join(''):'<p>この日の確認済み割引はありません。公式情報をご確認ください。</p>')+'<p class="discountMuted">県内の掲載対象館：'+c.theaters.map(esc).join('・')+'</p>';dialog.showModal();}return;}const day=e.target.closest('[data-discount-date]');if(day){selectedDate=day.dataset.discountDate;dateInput.value=selectedDate;updateUrl();render();summary.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});}if(e.target.closest('#discountPrev')||e.target.closest('#discountNext')){const shift=e.target.closest('#discountPrev')?-14:14;calendarStart=D.addDays(calendarStart,shift);if(calendarStart>monday(D.addDays(today,47)))calendarStart=monday(D.addDays(today,47));if(calendarStart<monday(today))calendarStart=monday(today);selectedDate=calendarStart<today?today:calendarStart;dateInput.value=selectedDate;updateUrl();render();}if(e.target.closest('#discountRetry'))load();});
 load();
})();
