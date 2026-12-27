'use strict';
/* English My Best 10: exact [Japanese source text, English text] pairs per file, used by scripts/build-en-best10.cjs.
   When the Japanese page changes, tests/cinelva-en-best10.test.cjs names the text that still needs English here. */
const YEAR_TITLE = ["'私の2026年ベスト10'", "'My Best 10 of 2026'"];
const EMPTY_IMAGE = ['映画を追加すると、ここに表示されます', 'Add movies and they will appear here'];
const IMAGE_LABEL = ["title+'。'+items.map((m,i)=>(i+1)+'位 '+artworkMovieTitle(m)).join('、')", "title+'. '+items.map((m,i)=>(i+1)+'. '+artworkMovieTitle(m)).join(', ')"];
/* The list is shared with the Japanese page, so it is always stored the way that page wrote it. */
const SAVE = q => [`localStorage.setItem(${q}cinemap-my-list${q},JSON.stringify(picks))`, `localStorage.setItem(${q}cinemap-my-list${q},JSON.stringify(picks.map(CinelvaBest10En.toStore)))`];
/* Design settings (title and poster language) are kept separately for each language. */
const SETTINGS = ['cinemap-my-saved-list', 'cinemap-en-my-saved-list'];
const MOVED = "'Moved “'+moved.title+'” to #'+(to+1)+'.'";

module.exports = {
  /* Code that reads Japanese input, not text shown to anyone. */
  keep: [
    '[ぁ-ゖ]', '/ー/g', '/[゙゚]/g', "'ー・、。，．,.!?！？）)」』】〕〉》ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ々:;：；／/'", '(\\d{4})\\s*年/', '/オールタイム|',
    '/^私の?オールタイムベスト/', '/^私の\\d{4}年ベスト10$/', '/[ 　・:：!！?？/／\\-－、,，]/', '/[ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ、。）」』!！?？・:：/／]/', '/[一-鿿]/', '>日本語</a>', "'日本語'",
  ],
  files: {
    'my-best10.html': [
      ['<html lang="ja"', '<html lang="en"'],
      ['2026年 映画ベスト10メーカー｜登録不要でシェア画像を作成 | Cinelva', 'My Best 10 Movies of 2026 – Free Top 10 Image Maker | Cinelva'],
      ['今年観た映画のベスト10を、ポスターをタップして選ぶだけでシェア用画像に。登録不要・無料。', 'Tap ten posters and turn your favorite movies of the year into an image to share. Free, no sign-up.'],
      ['2026年 映画ベスト10メーカー | Cinelva', 'My Best 10 Movies of 2026 | Cinelva'],
      ['10本選ぶだけで、シェア画像ができる。登録不要・無料。', 'Pick ten movies and get an image to share. Free, no sign-up.'],
      ['https://cinelva.app/my-best10"><script', 'https://cinelva.app/en/my-best10"><script'],
      ['<meta property="og:url" content="https://cinelva.app/my-best10">', '<meta property="og:url" content="https://cinelva.app/en/my-best10">'],
      ['assets/og-best10.png', 'assets/og-best10-en.png'],
      // One sort choice is no choice: the row shows only once the visitor has ratings to sort by.
      ['</style><meta property="og:image"', '.qpSort:has([data-sort="mine"][hidden]){display:none}</style><script src="js/best10-en.js?v=20261224"></script><meta property="og:image"'],
      [' <form class="gSearchForm" action="search.html" method="get">\n  <input class="gSearch" name="search" type="search" placeholder="映画・監督・俳優" autocomplete="off" aria-label="作品・監督・キャストを検索">\n  <button class="gSearchBtn" type="submit" aria-label="検索">⌕</button>\n </form>\n', ''],
      ['<a class="gLang" href="/en/my-best10" hreflang="en" lang="en" aria-label="English version">EN</a>', '<a class="gLang" href="/my-best10" hreflang="ja" lang="ja" aria-label="日本語版">日本語</a>'.replace('aria-label="日本語版"', 'aria-label="Japanese version"')],
      ['<a class="gBrand" href="index.html"', '<a class="gBrand" href="/en/"'],
      ['aria-label="メニュー"', 'aria-label="Menu"'], ['aria-label="閉じる"', 'aria-label="Close"'],
      [`  <div class="gDrawerGroup">見つける</div>
 <a href="index.html">カレンダー</a>
 <a href="discover.html">映画作品を探す</a>
 <a href="theaters.html">映画館を探す</a>
 <a href="experience.html">上映方式ガイド</a>
 <a href="rankings.html">ランキング</a>
 <div class="gDrawerGroup">記録する</div>
 <a href="my-cinelva/">鑑賞記録</a>
 <a href="my-best10.html" aria-current="page">My Best 10</a>
 <div class="gDrawerGroup">楽しむ</div>
 <a href="specials.html">クイズ・診断</a>
 <a href="feedback.html">ご意見・ご要望</a>`, `  <div class="gDrawerGroup">Explore</div>
 <a href="/en/">Calendar</a>
 <a href="/en/discover">Find movies</a>
 <a href="/en/theaters">Find cinemas</a>
 <a href="/en/experience">Screening formats</a>
 <a href="/en/rankings">Rankings</a>
 <div class="gDrawerGroup">Track</div>
 <a href="/en/my-cinelva/">My records</a>
 <a href="/en/my-best10" aria-current="page">My Best 10</a>
 <div class="gDrawerGroup">Play</div>
 <a href="/en/specials">Quizzes</a>
 <a href="/en/feedback">Feedback</a>`],
      ['完成イメージの例', 'Example of a finished image'], ['今年の公開作から選ぶ', 'Pick from this year’s releases'],
      ['★ MY評価の上位10をまとめて入れる', '★ Fill with my 10 highest-rated'], ['公開作から選ぶ', 'Pick your movies'], ['公開年を切り替え', 'Change release year'],
      ['公開作を絞り込む', 'Filter movies'], ['作品名・監督で絞り込む', 'Filter by title or director'], ['aria-label="並び順"', 'aria-label="Sort by"'], ['>話題順<', '>Popular<'], ['>MY評価順<', '>My rating<'],
      // Release dates in the data are Japanese, so date order is not offered here.
      ['<button type="button" data-sort="old" aria-pressed="false">公開が早い順</button><button type="button" data-sort="new" aria-pressed="false">公開が遅い順</button>', ''],
      ['← 横にスワイプで他の作品', '← Swipe for more'], ['矢印で他の作品を見る', 'Use the arrows for more'], ['一覧を広げる', 'Show as grid'], ['もっと見る', 'Show more'], ['0/10 選択中', '0/10 picked'], ['画像を確認 ↓', 'See image ↓'],
      ['ほかの方法で追加', 'Other ways to add'], ['一覧にない作品を追加（作品名で検索）', 'Can’t find it? Search by title'], ['追加する映画の作品名', 'Title of the movie to add'], ['作品名を入力', 'Movie title'],
      ['リスト名', 'List title'], ['ひとこと（任意）', 'Note (optional)'], ['>ひとこと<', '>Note<'], ['>ランキング <', '>Ranking <'], ['⋮⋮ をドラッグ、または ↑↓ で順位を入れ替え', 'Drag ⋮⋮ or use ↑↓ to reorder'],
      ['リストを保存', 'Save list'], ['保存済みを読み込む', 'Load saved list'], ['>クリア<', '>Clear<'], ['挿入する順位', 'Insert at'], ['>末尾<', '>End<'],
      ...Array.from({ length: 10 }, (_, i) => [`>${i + 1}位<`, `>#${i + 1}<`]),
      ['画像タイトル', 'Title language'], ['日本語タイトル', 'English title'], ['原題（英語）', 'Original title'], ['ポスターの言語', 'Poster language'], ['日本語版ポスター', 'Japanese poster'],
      ['<option value="english">英語版ポスター</option>', '<option value="english" selected>English poster</option>'],
      ['>レイアウト<', '>Layout<'], ['>モザイク<', '>Mosaic<'], ['>左右2列<', '>2 columns<'], ['>縦1列<', '>1 column<'], ['画像サイズ ', 'Image size '], ['縦長 · 4:5', 'Portrait · 4:5'],
      ['MY Ratingを画像に表示', 'Show my rating'], ['順位を画像に表示', 'Show ranks'], ['デザインテンプレート', 'Template'], ['data-badge="特集"', 'data-badge="Holiday"'], ['特集・ボルドーとキャンドル', 'Bordeaux and candles'],
      ['映写機とフィルムのクラシックシネマ', 'Projector and film'], ['赤い幕と客席の劇場スタイル', 'Red curtain and seats'], ['フィルムリールと映写室のアーカイブ', 'Film reels and projection room'], ['余白とタイポ中心', 'Space and type'], ['シネマブラック', 'Cinema black'], ['ブルーグレー', 'Blue grey'],
      ['画像にはポスター・作品名・順位を表示します。', 'The image shows each poster, title and rank.'], ['ランキング画像のプレビュー', 'Preview of your ranking image'], ['画像を残す', 'Keep the image'], ['PNGをダウンロード', 'Download PNG'],
      ['写真に保存', 'Save to Photos'], ['SNSに投稿', 'Share'], ['Xに投稿', 'Post to X'], ['Instagramに投稿', 'Post to Instagram'], ['その他のSNSに投稿', 'Share to another app'],
      ['<b>このリストはこの端末にだけ保存されます</b><span>データ削除や機種変更の前にバックアップを。</span><a href="data-backup.html">バックアップを保存する</a>', '<b>This list is saved only on this device</b><span>Save your image before clearing browser data or changing phones.</span>'],
      ['MY評価から', 'From my ratings'], ['上位10作品を反映', 'Use my top 10'], ['>基準<', '>Based on<'], ['年の基準', 'Year based on'], ['>観た年<', '>Year watched<'], ['>公開年<', '>Release year<'], ['>対象年<', '>Year<'], ['MY評価上位を反映する対象年', 'Year to take top ratings from'],
      ['対象年のMY評価上位10作品を確認してください。', 'Check your 10 highest-rated movies for this year.'], ['キャンセル', 'Cancel'], ['上書きして反映', 'Replace my list'],
      ['下の画像を長押しして「写真に保存」を選んでください。表示されない場合はSafariで開いてください。', 'Press and hold the image below, then choose “Save to Photos”. If the option does not appear, open this page in Safari.'], ['保存するランキング画像', 'Ranking image to save'],
      ['上映時間未確認', ''], ['順位を上げる', 'Move up'], ['順位を下げる', 'Move down'], ['作品を削除', 'Remove'],
      // Behavior: shared list in, English titles on screen.
      ['picks=picks.filter(m=>m&&typeof m.title==="string").slice(0,10)', 'picks=picks.filter(m=>m&&typeof m.title==="string").slice(0,10).map(CinelvaBest10En.toEn)'], SAVE('"'), SETTINGS,
      ['date=String(movie?.release_date||movie?.releaseDate||movie?.date||"").slice(0,10),validDate=/^\\d{4}-\\d{2}-\\d{2}$/.test(date)?date.replaceAll("-","/"):/^\\d{4}$/.test(String(movie?.year||""))?String(movie.year)+"年":"";', 'validDate=String(movie?.year||movie?.release_date||movie?.date||"").slice(0,4);'],
      ['`${runtime}分`', '`${runtime} min`'],
      ['const title=best10Normalize(movie.title),year=', 'const title=best10Normalize(CinelvaBest10En.jaTitle(movie)),year='], ['title===best10Normalize(candidate.title)&&', 'title===best10Normalize(CinelvaBest10En.jaTitle(candidate))&&'],
      ['const names=[m.title,m.original_title', 'const names=[m.title,m.ja?.title,m.original_title'],
      ['unique.set(k,{...m,director:m.director||m.directors?.[0]||""})', 'unique.set(k,CinelvaBest10En.toEn({...m,director:m.director||m.directors?.[0]||""}))'],
      ['const data=await response.json();successes++;collect(', 'const data=await response.json();successes++;await CinelvaBest10En.ready();collect('],
      ['records=window.CinelvaLibraryRecords.all();', 'records=window.CinelvaLibraryRecords.all().map(CinelvaBest10En.toEn);'], ["director:r.director||'',rating:r.rating}", "director:r.director||'',rating:r.rating,ja:r.ja}"],
      ['その作品は追加済みです。', 'That movie is already in your list.'], ['ランキングは10作品までです。', 'Your list holds up to 10 movies.'], ['"「"+movie.title+"」を"+(pos+1)+"位に追加しました。"', '"Added “"+movie.title+"” at #"+(pos+1)+"."'], ['movie.title||"作品"', 'movie.title||"Movie"'],
      ['候補を探しています…', 'Searching…'], ['該当する映画が見つかりませんでした。別の表記でもお試しください。', 'No movies found. Try another spelling.'], ['検索サーバーに接続できませんでした。時間をおいてお試しください。', 'Search is unavailable right now. Please try again later.'],
      ['現在のMy Best 10を保存しました。', 'Saved your My Best 10.'], ['保存済みのリストはありません。', 'There is no saved list.'], ['保存済みのMy Best 10を読み込みました.', 'Loaded your saved My Best 10.'],
      ['すべての年', 'All years'], ["new Option(year+'年',String(year))", 'new Option(String(year),String(year))'],
      ["basisLabel=yearSelect.value==='all'?'':basis==='watched'?'に観た作品の':'公開作品の';", "basisLabel=yearSelect.value==='all'?'all time':(basis==='watched'?'movies watched in ':'movies released in ')+yearSelect.value;"],
      ["rated.length?periodLabel(yearSelect.value)+basisLabel+'MY評価上位'+rated.length+'作品です。反映すると現在のランキングが置き換わります。'", "rated.length?'Your top '+rated.length+' by rating: '+basisLabel+'. This replaces your current list.'"],
      ['MY評価を付けた鑑賞済み作品がまだありません。', 'You have not rated any movies yet.'],
      ["periodLabel(yearSelect.value)+basisLabel.replace(/の$/,'')+'で、MY評価を付けた作品はありません。'", "'No rated '+basisLabel+'. '"], ['鑑賞日が未入力の記録は「公開年」で探せます。', 'Records without a watched date can be found by release year.'], ['「観た年」に切り替えると見つかる場合があります。', 'Try switching to year watched.'],
      ['対象の作品がありません', 'No movies to use'], ["'鑑賞記録を読み込めませんでした：'+e.message", "'Could not read your viewing records.'"], ["periodLabel(yearSelect.value)+'のMY評価上位'+selected.length+'作品を反映しました。'", "'Added your top '+selected.length+' by rating ('+periodLabel(yearSelect.value)+').'"],
      ['映画を選ぶと、ここに完成イメージが表示されます', 'Pick a movie to see your image here'], ['上の一覧から作品をタップすると、ここに順位が並びます。', 'Tap movies above and your ranking appears here.'],
      ['IMAX、Dolby Cinema、Dolby Atmos、4DX、ScreenXなどの名称は各社の商標または登録商標です。Cinelvaは各社と提携・承認関係にありません。', 'Movie titles and posters belong to their respective owners. Cinelva is not affiliated with them.'],
    ],
    'js/theme.js': [
      ["'../credits.html#data-status'", "'/en/credits#data-status'"], ["'cinelva-analytics.js'", "'/js/cinelva-analytics.js'"], ["'cinelva-global-search.js?", "'/js/cinelva-global-search.js?"], ["'cinelva-film-medium.js?", "'/js/cinelva-film-medium.js?"], ["'../feedback.html'", "'/en/feedback'"], ["'../specials.html'", "'/en/specials'"],
      ['クイズ・診断', 'Quizzes'], ['ご意見・ご要望', 'Feedback'], ['利用規約', 'Terms of use'], ["'../terms.html'", "'/terms'"], ['情報源と収録日時', 'Data sources'], ['表示テーマ', 'Theme'], ['端末に合わせる', 'Match device'], ['ライト', 'Light'], ['ダーク', 'Dark'],
    ],
    'js/my-cinemap-art.js': [
      YEAR_TITLE, EMPTY_IMAGE, IMAGE_LABEL,
      ["new Intl.Segmenter('ja',", "new Intl.Segmenter('en',"],
      ["'https://cinelva.app/best10'", "'https://cinelva.app/en/my-best10'"],
      ["'\\n#'+(year?year+'年':'')+'映画ベスト10 #Cinelva'", "'\\n#MyBest10 #Cinelva'"], ["year+'年の映画 My Best 10'", "'My Best 10 Movies of '+year"], ["'映画 All-Time Best 10'", "'My All-Time Best 10 Movies'"], ["'映画 My Best 10'", "'My Best 10 Movies'"],
      ['画像を準備中です。少し待ってからもう一度押してください。', 'Your image is still loading. Please try again in a moment.'], ['画像を準備中です。少し待ってからお試しください。', 'Your image is still loading. Please try again in a moment.'],
      ['Xを選ぶと、画像付きで投稿できます。', 'Choose X to post with your image.'], ['投稿したいアプリを選ぶと、画像付きで投稿できます。', 'Choose an app to post with your image.'], ['キャプションをコピーしました。Instagramの投稿画面で貼り付けてください。', 'Caption copied. Paste it into your Instagram post.'], ['Instagramを選んで投稿してください。', 'Choose Instagram to post.'],
      ['共有できませんでした。「写真に保存」から保存して投稿してください。', 'Sharing did not work. Use “Save to Photos”, then post the saved image.'], ["'（投稿文もコピー済み）'", "' (text copied too)'"], ["'（キャプションもコピー済み）'", "' (caption copied too)'"], ["'画像を保存しました'", "'Image saved'"],
      ['。投稿したいSNSで、保存した画像を添付してください。', '. Attach the saved image to your post.'], ['画像を保存しました。開いたXの投稿画面で、保存した画像を添付してください。', 'Image saved. Attach it to the X post that just opened.'], ['。Instagramはスマホのアプリから投稿してください。', '. Post to Instagram from the app on your phone.'],
      ['PNGをダウンロードしました。iPhoneでは「写真に保存」から画像を長押ししてください。', 'PNG downloaded. On iPhone, use “Save to Photos” to add it to your photos.'], ['画像を保存できませんでした。もう一度お試しください。', 'Could not save the image. Please try again.'], ['共有メニューから「写真に保存」を選べます。', 'Choose “Save Image” in the share menu.'],
    ],
    'js/my-cinemap-cinema-templates.js': [YEAR_TITLE, EMPTY_IMAGE, IMAGE_LABEL],
    'js/my-cinemap-mosaic-template.js': [YEAR_TITLE, EMPTY_IMAGE, IMAGE_LABEL],
    'js/my-best10-rating-import.js': [['オールタイムベスト', 'all time'], ["return String(period)+'年';", 'return String(period);'], ['1950年代以前', 'before 1950'], ["String(period)+'年代'", "String(period)+'s'"]],
    'js/best10-quick-picker.js': [
      ["'「'+film.title+'」を外しました。'", "'Removed “'+film.title+'”.'"], ["'「'+film.title+'」を'+list.length+'位に追加しました。'", "'Added “'+film.title+'” at #'+list.length+'.'"],
      ['入れ替える作品を選ぶ', 'Choose a movie to replace'], ['入れ替える作品をタップ', 'Tap a movie to replace'], ["'「'+film.title+'」を入れます'", "'Adding “'+film.title+'”'"], ["(i+1)+'位「'+m.title+'」と入れ替える'", "'Replace #'+(i+1)+' “'+m.title+'”'"],
      ["'「'+film.title+'」を'+(i+1)+'位に入れました（「'+old.title+'」と入れ替え）。'", "'Added “'+film.title+'” at #'+(i+1)+', replacing “'+old.title+'”.'"], ['やめる', 'Cancel'],
      ["(r>=0?'（'+(r+1)+'位・タップで外す）':'（タップで追加）')", "(r>=0?' (#'+(r+1)+', tap to remove)':' (tap to add)')"], ["'、MY評価'+score", "', my rating '+score"], ["n+'/10 選択中'", "n+'/10 picked'"],
      ['該当する作品がありません。上の検索から探せます。', 'No matches here. Try the title search below.'], ['たたむ', 'Collapse'], ['一覧を広げる', 'Show as grid'], ['読み込み中…', 'Loading…'], ['作品一覧を読み込めませんでした。下の検索から追加できます。', 'Could not load the list. You can still add movies by title below.'],
      ["new Option(y+'年',String(y))", 'new Option(String(y),String(y))'], ['norm(f.original_title).includes(q)', 'norm(f.original_title).includes(q)||norm(f.ja?.title).includes(q)'],
    ],
    'js/best10-rank-editor.js': [["'「'+moved.title+'」を'+(to+1)+'位に移動しました。'", MOVED]],
    'js/best10-poster-pick.js': [
      ["'「'+m.title+'」のポスターを'+(next==='en'?'英語版':'日本語版')+'にしました。'", "'Now using the '+(next==='en'?'English':'Japanese')+' poster for “'+m.title+'”.'"],
      ["(i+1)+'位のポスターを'+(current(m)==='en'?'日本語版':'英語版')+'に切り替え'", "'Switch #'+(i+1)+' to the '+(current(m)==='en'?'Japanese':'English')+' poster'"],
    ],
    'js/best10-canvas-drag.js': [
      ['画像の作品を長押しして、ドラッグで順位を入れ替え・下のゴミ箱で削除。ポスターは表示タブの「個別」で作品ごとに変更', 'Press and hold a movie, then drag to reorder or drop it on the bin to remove. Change posters one by one with “Per film” in the Show tab.'],
      ['ここで離すと削除', 'Drop here to remove'], ["'「'+gone.title+'」を削除しました。'", "'Removed “'+gone.title+'”.'"], ["'「'+moved.title+'」を'+(to+1)+'位に移動しました。'", MOVED],
    ],
    'js/best10-clear-all.js': [['選択した作品を全件クリア', 'Clear all picked movies'], ['全件クリア', 'Clear all'], ['すべてクリアしますか？', 'Clear everything?'], ['<span id="best10ClearCount"></span>の選択をすべて削除します。この操作は元に戻せません。', 'This removes <span id="best10ClearCount"></span> from your list and cannot be undone.'], ['キャンセル', 'Cancel'], ['すべて削除', 'Clear all'], ["picks.length+'作品'", "picks.length+(picks.length===1?' movie':' movies')"]],
    'js/best10-edit-hint.js': [['✎ 長押しで編集・並べ替え', '✎ Hold to edit or reorder']],
    'js/best10-title-edit.js': [['タイトルを編集', 'Edit title'], ['<label>タイトル<', '<label>Title<'], ['ひとこと（任意）', 'Note (optional)'], ['例：今年は豊作でした', 'e.g. What a year for movies'], ['キャンセル', 'Cancel'], ['>決定<', '>Done<'], ['✎ 編集', '✎ Edit'], ['タイトルを更新しました。', 'Title updated.']],
    'js/best10-style-dock.js': [
      SETTINGS, ['デザインを変える', 'Change the design'], ["'レイアウト'", "'Layout'"], ["'テンプレート'", "'Template'"], ["['display','表示']", "['display','Show']"], ["'フォント'", "'Font'"], ['Aa 映画', 'Aa Film'], ["['表示',el.checked", "['Show',el.checked"], ["'非表示'", "'Hide'"],
      ["'タイトル',['邦題','原題']", "'Title',['English','Original']"], ["'ポスター'", "'Poster'"], ["'全てJP版'", "'All JP'"], ["'全てEN版'", "'All EN'"], ["'個別'", "'Per film'"], ["['日本語版','英語版']", "['Japanese','English']"], ["'順位'", "'Rank'"], ["'MY Rating'", "'My rating'"],
    ],
    'js/cinelva-rail-nav.js': [['左の作品を見る', 'Previous movies'], ['右の作品を見る', 'More movies']],
    'js/my-cinemap-tools.js': [
      SAVE("'"), SETTINGS, ['${candidates.length}本', '${candidates.length}'], ['ランキングへ', 'Add'], ['候補から削除', 'Remove'], [' · 監督 $', ' · $'], ["textContent='編集'", "textContent='Edit'"], ['<label>監督<', '<label>Director<'], ['監督名', 'Director'], ['ひとこと（任意）', 'Note (optional)'], ['短いコメントを入れる', 'Short note'], ['この作品を差し替え', 'Replace this movie'],
      ['私のベスト10', 'My Best 10'], ['（コピー）', ' (copy)'], ['元のリストを保存し、編集用のコピーを作りました。', 'Saved the original and made a copy to edit.'], ['テンプレートで構図・質感・タイポグラフィまで変わります。', ''], ['`${i+1}位を差し替える作品を検索`', '`Search for a movie to replace #${i+1}`'], ['`${i+1}位「${picks[i]?.title||\'\'}」を差し替えます。`', '`Replacing #${i+1} “${picks[i]?.title||\'\'}”.`'], ['`あと${10-picks.length}本`', '`${10-picks.length} to go`'], ["'完成'", "'Done'"], ['候補箱', 'Shortlist'], ['0本', '0'], ['このリストを複製', 'Duplicate list'],
    ],
    'js/my-cinemap-art-direction.js': [
      SAVE("'"), SETTINGS, ['映写機とフィルムのクラシックシネマ', 'Projector and film'], ['赤い幕と客席の劇場スタイル', 'Red curtain and seats'], ['フィルムリールと映写室のアーカイブ', 'Film reels and projection room'],
      ["if(!text.includes('ポスター')&&!text.includes('場面写真')&&!text.includes('再配布の許諾'))return;", "if(!text.includes('each poster'))return;"], ['画像はポスター・作品名・順位で作成します。', 'The image shows each poster, title and rank.'], ["'フォント<select", "'Font<select"], ['Editorial 3種 + Cinema 3種', ''],
    ],
  },
};
