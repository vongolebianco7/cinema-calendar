(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.VivantDiagnosis = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const AXES = ['trust', 'nerve', 'empathy', 'curiosity', 'patience', 'mischief'];
  const questions = [
    { prompt: '旅先で予定が空いたら、どう過ごしますか？', choices: [
      ['a', '気になっていた喫茶店に入ってみる', { curiosity: 2, empathy: 1 }], ['b', '少し足を延ばして、景色のいい場所を探す', { nerve: 2, curiosity: 1 }], ['c', '宿の人に、この町のおすすめを聞く', { trust: 2, patience: 1 }], ['d', '近くを歩いて、面白そうな店をのぞく', { mischief: 1, empathy: 1, curiosity: 1 }]] },
    { prompt: '待ち合わせより早く着いたら、どうしますか？', choices: [
      ['a', '周りの様子を見ながら、のんびり待つ', { curiosity: 1, patience: 2 }], ['b', '先に店に入って、席を見ておく', { nerve: 1, trust: 1, patience: 1 }], ['c', '相手が来たときの話題を考える', { mischief: 2, empathy: 1 }], ['d', 'このあとの予定をもう一度確認する', { patience: 2, curiosity: 1 }]] },
    { prompt: '食堂で最後の一皿が残っていたら？', choices: [
      ['a', '一緒にいる人に、食べたいか聞く', { empathy: 2, trust: 1 }], ['b', '店の人に、どんな料理か尋ねる', { trust: 1, curiosity: 2 }], ['c', 'みんなの様子を見てから決める', { patience: 2, empathy: 1 }], ['d', '思い切って頼んでみる', { nerve: 2, mischief: 1 }]] },
    { prompt: '知らない街を歩いていたら、急に雨が降ってきました。', choices: [
      ['a', '近くの人に、雨宿りできる場所を聞く', { trust: 2, empathy: 1 }], ['b', '雨の中でも、そのまま歩いてみる', { nerve: 2, mischief: 1 }], ['c', '店先で雨が弱まるのを待つ', { patience: 2, curiosity: 1 }], ['d', '傘を買って、気になる店にも寄る', { curiosity: 2, empathy: 1 }]] },
    { prompt: '引き出しの中から、見覚えのない鍵が出てきました。', choices: [
      ['a', '誰の鍵か、家族や持ち主に聞く', { trust: 2, curiosity: 1 }], ['b', '形をよく見て、何に使う鍵か考える', { curiosity: 2, patience: 1 }], ['c', 'なくさないよう、決まった場所にしまう', { patience: 2, empathy: 1 }], ['d', '宝箱の鍵かもしれない、と想像してみる', { mischief: 2, curiosity: 1 }]] },
    { prompt: '友人に「どこでもいいよ」と言われたら？', choices: [
      ['a', '行き先の候補を二つ出して、選んでもらう', { empathy: 2, patience: 1 }], ['b', '自分が行きたい場所を提案する', { nerve: 2, trust: 1 }], ['c', '前に気に入っていた場所を思い出す', { empathy: 1, curiosity: 2 }], ['d', 'くじ引きで決めてみる', { mischief: 2, patience: 1 }]] },
    { prompt: '旅行の荷物に、ひとつだけ足すなら？', choices: [
      ['a', '旅先で気づいたことを書けるノート', { patience: 2, curiosity: 1 }], ['b', '一緒に行く人に渡すお菓子', { empathy: 2, trust: 1 }], ['c', '予定を決めずに動ける時間', { nerve: 1, curiosity: 2 }], ['d', '会話のきっかけになりそうな小物', { mischief: 2, empathy: 1 }]] },
    { prompt: '帰り道、道に迷っている子どもを見かけたら？', choices: [
      ['a', '目線を合わせて、困っていないか聞く', { empathy: 2, trust: 1 }], ['b', '近くの大人や店の人にも助けを求める', { trust: 2, patience: 1 }], ['c', '周りを見て、案内できる場所を探す', { curiosity: 2, patience: 1 }], ['d', 'まず安心してもらえるよう、明るく話しかける', { mischief: 1, empathy: 2 }]] },
    { prompt: '初めて入ったお店で、メニューが決まらないときは？', choices: [
      ['a', '店員さんに「おすすめは？」と聞いてみる', { trust: 2, curiosity: 1 }], ['b', '目をつぶって指さし、出会いに任せる', { nerve: 2, mischief: 1 }], ['c', 'メニューを端から読み比べて、じっくり選ぶ', { patience: 2, curiosity: 1 }], ['d', '一緒にいる人と違うものを頼み、分け合う', { empathy: 2, mischief: 1 }]
    ] },
    { prompt: '旅行の集合時間になっても、ひとりだけ来ていません。', choices: [
      ['a', '出発の準備を進めながら、連絡を待つ', { patience: 2, trust: 1 }], ['b', 'すぐに電話をかけて、状況を確かめる', { nerve: 2, trust: 1 }], ['c', '「寝坊かな？」と言って、場の空気を和ませる', { mischief: 2, empathy: 1 }], ['d', '心配になって、様子を見に行く', { empathy: 2, nerve: 1 }]
    ] },
    { prompt: '新しい趣味を始めるなら、どうしますか？', choices: [
      ['a', 'まず詳しい人に、始め方を聞いてみる', { trust: 2, curiosity: 1 }], ['b', '道具をそろえて、さっそく試してみる', { nerve: 2, curiosity: 1 }], ['c', '基本から順番に、少しずつ続ける', { patience: 2, trust: 1 }], ['d', '自分なりの変わったやり方を試してみる', { mischief: 2, nerve: 1 }]
    ] },
    { prompt: '友人が少し落ち込んでいる様子です。', choices: [
      ['a', '何も聞かず、しばらくそばにいる', { empathy: 2, patience: 1 }], ['b', '何があったのか、まず話を聞く', { trust: 2, empathy: 1 }], ['c', '思い切って、外に連れ出してみる', { nerve: 2, empathy: 1 }], ['d', 'くだらない話をして、少し笑ってもらう', { mischief: 2, empathy: 1 }]
    ] }
  ].map((question, qIndex) => {
    // Rotate the display order per question so "always the top button" does not map to one personality axis.
    const shift = (qIndex * 3 + 1) % question.choices.length;
    const rotated = question.choices.slice(shift).concat(question.choices.slice(0, shift));
    return { prompt: question.prompt, choices: rotated.map(([id, label, traits]) => ({ id, label, traits })) };
  });

  const resultRows = [
    ['r01','別班','現地対応員','nerve curiosity mischief','現地の変化を確認し、必要な場面では自分で判断して動く仕事です。'],
    ['r02','公安','情報分析官','curiosity patience trust','複数の情報を照合し、見落としを減らして判断材料を整える仕事です。'],
    ['r03','テント','交渉担当','trust empathy patience','相手の事情を聞き、信頼関係をつくりながら交渉を進める役割です。'],
    ['r04','丸菱商事','海外事業開発','trust curiosity nerve','現地の人や市場を知り、その理解を事業の機会につなげる役割です。'],
    ['r05','警視庁','捜査支援','patience curiosity nerve','小さな違和感を拾い、証拠を順に確かめて全体像を探る役割です。'],
    ['r06','自衛隊','後方支援','patience empathy trust','仲間や現場の状況を見て、必要な物や支援を整える役割です。'],
    ['r07','バルカ共和国','通訳・調整役','empathy trust curiosity','言葉や文化の違いをほどき、双方に伝わる説明をする役割です。'],
    ['r08','日本大使館','文化交流担当','curiosity empathy mischief','相手の文化を知り、人と人が話しやすいきっかけをつくる役割です。'],
    ['r09','バルカ警察','現場連絡係','nerve trust empathy','現場の人に声をかけ、必要な情報を関係者へ届ける仕事です。'],
    ['r10','ノゴーン・ベキ一行','土地交渉の窓口','patience trust empathy','相手の考えを急がず聞き、合意できる条件を探す仕事です。'],
    ['r11','丸菱商事','稟議書の守護神','patience mischief trust','手順や資料を整え、関係者が動きやすい状態をつくる役割です。'],
    ['r12','公安','会議室・資料管理','patience curiosity empathy','会議の記録や資料を丁寧に扱い、判断に必要な情報を正しく保つ役割です。'],
    ['r13','別班','出張手配の達人','trust patience nerve','人の予定や移動を見通し、無理のない行動計画を整える仕事です。'],
    ['r14','テント','現地食堂の広報','mischief empathy nerve','食堂や地域で人の輪を広げ、親しみやすく情報を伝える役割です。'],
    ['r15','バルカ観光局','迷子案内の名人','empathy curiosity patience','困っている人の話を聞き、周囲の情報から必要な案内を見つける役割です。'],
    ['r16','警視庁','差し入れ担当','empathy patience mischief','仲間の様子を見て、場の負担を和らげる支え方をする役割です。'],
    ['r17','丸菱商事','送別会幹事','mischief trust empathy','参加者の希望を集め、みんなが楽しめる段取りを組む仕事です。'],
    ['r18','別班','作戦会議のホワイトボード係','mischief curiosity nerve','散らかった意見を整理し、見える形にして次の話し合いへつなぐ役割です。']
  ];
  const results = resultRows.map(([id, organization, role, axisText, reason]) => {
    const axes = axisText.split(' ');
    const vector = Object.fromEntries(AXES.map(axis => [axis, axes.slice(0, 2).includes(axis) ? 2 : 0]));
    // Ordered 3-axis signature (weights 3/2/1), centered and unit-length so no result is favored by its axis mix.
    const raw = AXES.map(axis => [3, 2, 1][axes.indexOf(axis)] || 0);
    const mean = raw.reduce((a, b) => a + b, 0) / raw.length;
    const centered = raw.map(value => value - mean);
    const norm = Math.hypot(...centered) || 1;
    const match = centered.map(value => value / norm);
    return { id, organization, role, vector, match, reason };
  });

  const genreRows = [
    ['アクション','nerve curiosity', 'マッドマックス 怒りのデス・ロード|ダイ・ハード|ミッション：インポッシブル／ゴースト・プロトコル|ターミネーター2|エイリアン2|グラディエーター|ジョン・ウィック|スピード|トップガン マーヴェリック|ベイビー・ドライバー'],
    ['SF','curiosity patience','2001年宇宙の旅|ブレードランナー|ブレードランナー 2049|インターステラー|メッセージ|エイリアン|E.T.|バック・トゥ・ザ・フューチャー|マトリックス|ターミネーター'],
    ['ドラマ','empathy patience','ショーシャンクの空に|フォレスト・ガンプ／一期一会|グリーンブック|レインマン|東京物語|パラサイト 半地下の家族|万引き家族|ライフ・イズ・ビューティフル|グッド・ウィル・ハンティング／旅立ち|英国王のスピーチ'],
    ['コメディ','mischief empathy','ホーム・アローン|ローマの休日|ゴーストバスターズ|バック・トゥ・ザ・フューチャー PART2|スクール・オブ・ロック|グランド・ブダペスト・ホテル|トゥルーマン・ショー|アメリ|天使にラブ・ソングを…|テルマエ・ロマエ'],
    ['アニメーション','curiosity empathy','となりのトトロ|千と千尋の神隠し|もののけ姫|君の名は。|トイ・ストーリー|ウォーリー|スパイダーマン：スパイダーバース|インサイド・ヘッド|ファインディング・ニモ|美女と野獣'],
    ['アドベンチャー','nerve curiosity','インディ・ジョーンズ／最後の聖戦|ジュラシック・パーク|ロード・オブ・ザ・リング／旅の仲間|パイレーツ・オブ・カリビアン／呪われた海賊たち|ライフ・オブ・パイ／トラと漂流した227日|スタンド・バイ・ミー|グーニーズ|アラビアのロレンス|レヴェナント：蘇えりし者|アバター'],
    ['犯罪','patience nerve','ゴッドファーザー|ゴッドファーザー PART II|パルプ・フィクション|ヒート|セブン|レオン|ユージュアル・サスペクツ|オーシャンズ11|羅生門|ジョーカー'],
    ['サスペンス','curiosity patience','羊たちの沈黙|裏窓|めまい|プレステージ|ゾディアック|ゴーン・ガール|セッション|ユージュアル・サスペクツ|オールド・ボーイ|CURE'],
    ['ロマンス','empathy trust','タイタニック|恋人たちの予感|ビフォア・サンライズ 恋人までの距離|ラ・ラ・ランド|きみに読む物語|君に読む物語|花束みたいな恋をした|シェルブールの雨傘|ブロークバック・マウンテン|エターナル・サンシャイン'],
    ['ホラー','nerve curiosity','シャイニング|エクソシスト|ジョーズ|ゲット・アウト|リング|ナイト・オブ・ザ・リビングデッド|ヘレディタリー／継承|ミッドサマー|チャイルド・プレイ|クワイエット・プレイス'],
    ['ファンタジー','curiosity empathy','オズの魔法使|ハリー・ポッターと賢者の石|パンズ・ラビリンス|シェイプ・オブ・ウォーター|ビッグ・フィッシュ|もののけ姫|美女と野獣|アラジン|ネバーエンディング・ストーリー|パイレーツ・オブ・カリビアン／デッドマンズ・チェスト'],
    ['ミュージカル','mischief empathy','雨に唄えば|サウンド・オブ・ミュージック|ウエスト・サイド物語|シカゴ|グレイテスト・ショーマン|ヘアスプレー|アナと雪の女王|レ・ミゼラブル|ムーラン・ルージュ|ブルース・ブラザース']
  ];
  let movieNo = 0;
  const movies = genreRows.flatMap(([genre, traitText, titles]) => titles.split('|').map(title => ({
    id: `film-${String(++movieNo).padStart(3, '0')}`, title, genre,
    traits: Object.fromEntries(AXES.map(axis => [axis, traitText.split(' ').includes(axis) ? 2 : 0]))
  })));

  const curatedRows = [
    ['アクション','nerve curiosity','ザ・レイド|燃えよドラゴン'],
    ['SF','curiosity patience','惑星ソラリス|ストーカー'],
    ['ドラマ','empathy patience','生きる|別離'],
    ['コメディ','mischief empathy','タンポポ|プレイタイム'],
    ['アニメーション','curiosity empathy','パーフェクトブルー|千年女優'],
    ['アドベンチャー','nerve curiosity','恐怖の報酬|アギーレ／神の怒り'],
    ['犯罪','patience nerve','預言者|カンバセーション…盗聴…'],
    ['サスペンス','curiosity patience','CURE|バーニング'],
    ['ロマンス','empathy trust','花様年華|燃ゆる女の肖像'],
    ['ホラー','nerve curiosity','オーディション|哭声／コクソン'],
    ['ファンタジー','curiosity empathy','ロスト・チルドレン|グリーン・ナイト'],
    ['ミュージカル','mischief empathy','ダンサー・イン・ザ・ダーク|ONCE ダブリンの街角で']
  ].flatMap(([genre, traitText, titles]) => titles.split('|').map(title => ({
    id: `film-${String(++movieNo).padStart(3, '0')}`, title, genre,
    traits: Object.fromEntries(AXES.map(axis => [axis, traitText.split(' ').includes(axis) ? 2 : 0]))
  })));
  movies.push(...curatedRows);
  const curatedTitles = new Set(curatedRows.map(movie => movie.title));

  function hash(text) {
    let value = 2166136261;
    for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
    return value >>> 0;
  }
  function scoreAnswers(answerIds) {
    const ids = Array.isArray(answerIds) ? answerIds : [];
    const scores = Object.fromEntries(AXES.map(axis => [axis, 0]));
    questions.forEach((question, index) => {
      const choice = question.choices.find(item => item.id === ids[index]);
      if (choice) for (const axis of AXES) scores[axis] += choice.traits[axis] || 0;
    });
    return scores;
  }
  function similarity(left, right) {
    return AXES.reduce((total, axis) => total + left[axis] * right[axis], 0);
  }
  const traitLabels = {
    trust: '人の話を聞いてから動く',
    nerve: '必要な場面でまず行動する',
    empathy: '相手の気持ちを考える',
    curiosity: '気になることを確かめる',
    patience: '急がず順番に進める',
    mischief: '発想を切り替えて場を和ませる'
  };
  // Per-axis mean/spread of raw scores under uniformly random answers, so a person who
  // leans on one axis (e.g. always the kind option) is compared by *relative* strength.
  const axisStats = (() => {
    const mean = {}; const variance = {};
    for (const axis of AXES) {
      let m = 0; let v = 0;
      for (const question of questions) {
        const values = question.choices.map(choice => choice.traits[axis] || 0);
        const qm = values.reduce((a, b) => a + b, 0) / values.length;
        m += qm; v += values.reduce((a, b) => a + (b - qm) ** 2, 0) / values.length;
      }
      mean[axis] = m; variance[axis] = Math.sqrt(v) || 1;
    }
    return { mean, spread: variance };
  })();
  function matchScore(scores, result) {
    const z = AXES.map(axis => (scores[axis] - axisStats.mean[axis]) / axisStats.spread[axis]);
    const zMean = z.reduce((a, b) => a + b, 0) / z.length;
    return z.reduce((total, value, i) => total + (value - zMean) * result.match[i], 0);
  }
  function getResult(answerIds) {
    const scores = scoreAnswers(answerIds);
    const selected = results.map((result, index) => ({ result, index, score: matchScore(scores, result) }))
      .sort((a, b) => b.score - a.score || (hash(`${(answerIds || []).join('|')}:${a.result.id}`) - hash(`${(answerIds || []).join('|')}:${b.result.id}`)))[0].result;
    const strongest = AXES.map((axis, index) => ({ axis, index, score: scores[axis] }))
      .sort((a, b) => b.score - a.score || a.index - b.index).slice(0, 2);
    return {
      ...selected,
      reason: `回答では「${traitLabels[strongest[0].axis]}」傾向と「${traitLabels[strongest[1].axis]}」傾向が目立ちました。${selected.organization}の${selected.role}は、${selected.reason}`
    };
  }
  const favoritePosters = {
    'ショーシャンクの空に': { tmdbId: 278, poster: 'https://image.tmdb.org/t/p/w342/xQY1yhixcSSfKRhdlhzwN8Mra6q.jpg' },
    '千と千尋の神隠し': { tmdbId: 129, poster: 'https://image.tmdb.org/t/p/w342/8TEs6twIANAc2qiU8m17JO8Ujcx.jpg' },
    'インターステラー': { tmdbId: 157336, poster: 'https://image.tmdb.org/t/p/w500/auQjFBfCWSL6DpQhWVCZ6wFtDm6.jpg' },
    'トップガン マーヴェリック': { tmdbId: 361743, poster: 'https://image.tmdb.org/t/p/w500/qw19Vqa16HlmKyxCADncAlb0SWg.jpg' },
    'ゴッドファーザー': { tmdbId: 238, poster: 'https://image.tmdb.org/t/p/w342/hJ1oIGxEoskl4YfNpQ4AFUO5uub.jpg' },
    'パラサイト 半地下の家族': { tmdbId: 496243, poster: 'https://image.tmdb.org/t/p/w342/xOvSmS1oMZUBUTqNU8slwRIokaZ.jpg' },
    'ホーム・アローン': { tmdbId: 771, poster: 'https://image.tmdb.org/t/p/w342/AoKSltQdb6DKwUFfP4rIVTU6G0N.jpg' },
    'タイタニック': { tmdbId: 597, poster: 'https://image.tmdb.org/t/p/w342/ofhCnW6i7mQIiLSSucBHqZQ7XT7.jpg' },
    'バック・トゥ・ザ・フューチャー': { tmdbId: 105, poster: 'https://image.tmdb.org/t/p/w500/dZFaLrpdH2roAt5ZCjAye6DynT1.jpg' }
  };
  Object.assign(favoritePosters, {
    'ターミネーター2': { tmdbId: 280, poster: 'https://image.tmdb.org/t/p/w342/oCwo7ALD3LftLqy0Oj6U669u4fU.jpg' },
    'マトリックス': { tmdbId: 603, poster: 'https://image.tmdb.org/t/p/w342/tlSn7UnfH2LxrBRwfTLs3JSYOTO.jpg' },
    'フォレスト・ガンプ／一期一会': { tmdbId: 13, poster: 'https://image.tmdb.org/t/p/w342/98LQsdCFEP9ubfhDI8YOB72AkOm.jpg' },
    'もののけ姫': { tmdbId: 128, poster: 'https://image.tmdb.org/t/p/w342/mVdz3vlmioKWZaHTGfu99zIuayZ.jpg' },
    '君の名は。': { tmdbId: 372058, poster: 'https://image.tmdb.org/t/p/w342/yLglTwyFOUZt5fNKm0PWL1PK5gm.jpg' },
    'パルプ・フィクション': { tmdbId: 680, poster: 'https://image.tmdb.org/t/p/w342/8IT4wjo8EH1DlgSfgXuyqz36z8Z.jpg' },
    'レオン': { tmdbId: 101, poster: 'https://image.tmdb.org/t/p/w342/jpsi605USbZyqCvgOU3RZ5yzm25.jpg' },
    'プレステージ': { tmdbId: 1124, poster: 'https://image.tmdb.org/t/p/w342/z3loPJk9ZnIw37PQOnLTsMy8mpY.jpg' },
    'エターナル・サンシャイン': { tmdbId: 38, poster: 'https://image.tmdb.org/t/p/w342/vC4Dsk9xPcxeBMkvTme709THvMl.jpg' }
  });
  const favoriteChoices = Object.entries(favoritePosters)
    .map(([title, artwork]) => {
      const movie = movies.find(candidate => candidate.title === title);
      return movie ? { ...movie, ...artwork } : null;
    }).filter(Boolean);
  /* Film pool (data/vivant-film-pool.json): recognisable favourites and recent films with TMDB posters.
     Without it, the built-in lists above are used. */
  const genreTraits = {
    'アクション': 'nerve curiosity', 'SF': 'curiosity patience', 'ドラマ': 'empathy patience', 'コメディ': 'mischief empathy',
    'アニメーション': 'curiosity empathy', 'アドベンチャー': 'nerve curiosity', '犯罪': 'patience nerve', 'サスペンス': 'curiosity patience',
    'ロマンス': 'empathy trust', 'ホラー': 'nerve curiosity', 'ファンタジー': 'curiosity empathy', 'ミュージカル': 'mischief empathy'
  };
  const traitsFor = genres => Object.fromEntries(AXES.map(axis => [axis, genres.some(genre => String(genreTraits[genre] || '').split(' ').includes(axis)) ? 2 : 0]));
  const posterOk = url => /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(String(url || ''));
  let pool = null;
  const keyOf = value => String(value || '').normalize('NFKC').toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
  // Hand-picked film (poster required) with the one-line reason it is recommended.
  function curatedFilm(row) {
    if (!row.title || !posterOk(row.poster) || !row.reason) return null;
    return { id: `tmdb-${row.id}`, tmdbId: Number(row.id) || null, title: String(row.title), year: Number(row.year) || null, genre: '', genres: [], poster: row.poster, votes: 0, traits: traitsFor([]), reason: String(row.reason) };
  }
  function poolFilm(row) {
    const genres = (Array.isArray(row.genres) ? row.genres : []).filter(genre => genreTraits[genre]);
    if (!row.title || !genres.length || !posterOk(row.poster)) return null;
    return { id: `tmdb-${row.id}`, tmdbId: Number(row.id) || null, title: String(row.title), year: Number(row.year) || null, genre: genres[0], genres, poster: row.poster, votes: Number(row.votes) || 0, traits: traitsFor(genres) };
  }
  function setFilmPool(data) {
    const favorites = (data?.favorites || []).map(poolFilm).filter(Boolean);
    const films = (data?.films || []).map(poolFilm).filter(Boolean);
    const related = {}, roles = {};
    for (const [title, rows] of Object.entries(data?.curated?.related || {})) related[keyOf(title)] = { title, films: (rows || []).map(curatedFilm).filter(Boolean) };
    for (const [id, rows] of Object.entries(data?.curated?.roles || {})) roles[id] = (rows || []).map(curatedFilm).filter(Boolean);
    pool = favorites.length >= 18 && films.length >= 30 ? { favorites, films, related, roles } : null;
    return Boolean(pool);
  }
  /* Franchise / era / genre spread for the two favourite-film rounds: no run of one franchise (e.g. the MCU),
     and each round mixes older, mid and recent films and limits animation. */
  const franchiseRules = [
    ['mcu', /アベンジャーズ|アイアンマン|スパイダーマン|キャプテン・アメリカ|マイティ・ソー|ガーディアンズ|ブラックパンサー|ドクター・ストレンジ|アントマン|シビル・ウォー/],
    ['hp', /ハリー・ポッター/], ['lotr', /ロード・オブ・ザ・リング/], ['batman', /ダークナイト|バットマン/], ['ghibli', /千と千尋|もののけ|ハウル|ポニョ|風立ちぬ|かぐや姫|マーニー|コクリコ|アリエッティ|猫の恩返し|君たちはどう/],
    ['shinkai', /君の名は|天気の子|すずめ|秒速|言の葉/], ['kimetsu', /鬼滅/], ['dragonball', /ドラゴンボール/], ['godzilla', /ゴジラ/], ['jurassic', /ジュラシック/], ['starwars', /スター・ウォーズ/]
  ];
  const franchiseOf = title => { const hit = franchiseRules.find(([, pattern]) => pattern.test(title)); return hit ? hit[0] : null; };
  /* The pool's release year can be a re-release year; correct the few well-known ones used for the era mix. */
  const knownYears = { 'インターステラー': 2014, 'インセプション': 2010, 'ダークナイト': 2008, 'ジョーカー': 2019, 'マッドマックス 怒りのデス・ロード': 2015, 'ロード・オブ・ザ・リング': 2001, 'ダンケルク': 2017, 'オッペンハイマー': 2023 };
  const eraOf = film => { const year = knownYears[film.title] || film.year || 2010; return year < 2008 ? 0 : year < 2017 ? 1 : 2; };
  function createFavoriteRounds(random = Math.random) {
    const shuffled = [...(pool ? pool.favorites : favoriteChoices)];
    for (let index = shuffled.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(random() * (index + 1));
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    const used = new Set(), rounds = [];
    for (let round = 0; round < 2; round++) {
      const picked = [], franchises = new Set(); let animation = 0;
      const allowed = film => !used.has(film.title) && !franchises.has(franchiseOf(film.title)) && !((film.genres || [film.genre])[0] === 'アニメーション' && animation >= 2);
      const take = film => { picked.push(film); used.add(film.title); const key = franchiseOf(film.title); if (key) franchises.add(key); if ((film.genres || [film.genre])[0] === 'アニメーション') animation++; };
      for (let slot = 0; slot < 9; slot++) {
        const era = slot % 3, film = shuffled.find(candidate => allowed(candidate) && eraOf(candidate) === era) || shuffled.find(allowed) || shuffled.find(candidate => !used.has(candidate.title));
        if (film) take(film);
      }
      for (let index = picked.length - 1; index > 0; index--) {
        const swapIndex = Math.floor(random() * (index + 1));
        [picked[index], picked[swapIndex]] = [picked[swapIndex], picked[index]];
      }
      rounds.push(picked);
    }
    return rounds;
  }
  /* Three picks, each with a reason:
     1. a film related to each chosen favourite (same director / theme, hand-picked; one per favourite),
     2. a film hand-picked for the diagnosed role,
     3. the best trait/genre match for the answers (fallback also fills any slot that has no candidate). */
  function recommendFromPool(answerIds, watchedIds, favoriteTitle, random) {
    const profile = scoreAnswers(answerIds);
    const result = getResult(answerIds);
    const favoriteKeys = (Array.isArray(favoriteTitle) ? favoriteTitle : [favoriteTitle]).filter(Boolean).map(keyOf);
    const favorites = [...pool.favorites, ...pool.films].filter(movie => favoriteKeys.includes(keyOf(movie.title)));
    const excluded = new Set([...(watchedIds || []), ...favorites.map(movie => movie.id)]);
    const taken = new Set(favoriteKeys);
    const roll = () => Math.max(0, Math.min(0.999999999, Number(random()) || 0));
    const take = (candidates, makeReason) => {
      const open = candidates.filter(movie => !excluded.has(movie.id) && !taken.has(keyOf(movie.title)));
      if (!open.length) return null;
      const movie = open[Math.floor(roll() * open.length)];
      taken.add(keyOf(movie.title));
      return { ...movie, reason: makeReason(movie) };
    };
    const selected = [];
    // 1. Related to a favourite: alternate between the two chosen favourites.
    const related = favoriteKeys.map(key => pool.related[key]).filter(Boolean);
    // One related film per chosen favourite (two favourites -> two related picks), then the role pick.
    for (const entry of related.slice(0, 2)) {
      const pickRelated = take(entry.films, movie => `『${entry.title}』が好きなあなたへ：${movie.reason}`);
      if (pickRelated) selected.push(pickRelated);
    }
    // 2. Hand-picked for the diagnosed role.
    const rolePick = take(pool.roles[result.id] || [], movie => `${result.role}タイプに：${movie.reason}`);
    if (rolePick) selected.push(rolePick);
    // A second related film when there is no role list, or to complete the three.
    for (const entry of related) {
      if (selected.length >= 3) break;
      const more = take(entry.films, movie => `『${entry.title}』が好きなあなたへ：${movie.reason}`);
      if (more) selected.push(more);
    }
    // 3. Trait/genre match, favouring genres of the chosen favourites.
    const favoriteGenres = new Set(favorites.flatMap(movie => movie.genres));
    const ranked = pool.films.filter(movie => !excluded.has(movie.id) && !taken.has(keyOf(movie.title))).map(movie => ({
      movie,
      score: similarity(profile, movie.traits) + similarity(result.vector, movie.traits) * 0.2 + (movie.genres.some(genre => favoriteGenres.has(genre)) ? 6 : 0)
    })).sort((a, b) => b.score - a.score || b.movie.votes - a.movie.votes);
    const usedGenres = new Set(selected.map(movie => movie.genre));
    while (selected.length < 3) {
      const available = ranked.filter(item => !taken.has(keyOf(item.movie.title)) && (!usedGenres.has(item.movie.genre) || ranked.length < 3));
      if (!available.length) break;
      const item = available[Math.floor(roll() * Math.min(20, available.length))];
      taken.add(keyOf(item.movie.title)); usedGenres.add(item.movie.genre);
      const shared = item.movie.genres.find(genre => favoriteGenres.has(genre));
      selected.push({ ...item.movie, reason: shared ? `好きな作品と同じ${shared}で、あなたの回答の傾向にも合う` : `あなたの回答の傾向（${result.axisText || result.role}）に合う${item.movie.genre}` });
    }
    return selected;
  }
  function recommendMovies(answerIds, watchedIds = [], favoriteTitle = '', random = Math.random) {
    if (pool) return recommendFromPool(answerIds, watchedIds, favoriteTitle, random);
    const profile = scoreAnswers(answerIds);
    const result = getResult(answerIds);
    const excluded = new Set(watchedIds);
    const titleKey = value => String(value || '').normalize('NFKC').toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
    const favoriteTitles = (Array.isArray(favoriteTitle) ? favoriteTitle : [favoriteTitle]).filter(Boolean);
    const favorites = favoriteTitles.map(title => movies.find(movie => titleKey(movie.title) === titleKey(title))).filter(Boolean);
    favorites.forEach(favorite => excluded.add(favorite.id));
    const seenTitles = new Set();
    const ranked = movies.filter(movie => {
      if (!curatedTitles.has(movie.title) || excluded.has(movie.id) || seenTitles.has(movie.title)) return false;
      seenTitles.add(movie.title);
      return true;
    }).map(movie => ({
      movie,
      score: similarity(profile, movie.traits) + similarity(result.vector, movie.traits) * 0.2 + (favorites.some(favorite => movie.genre === favorite.genre) ? 20 : 0)
    })).sort((a, b) => b.score - a.score || a.movie.id.localeCompare(b.movie.id));
    const selected = [];
    const genres = new Set();
    while (selected.length < 3) {
      const available = ranked.filter(item => !genres.has(item.movie.genre) && !selected.some(movie => movie.id === item.movie.id));
      if (!available.length) break;
      // Stay near the strongest profile matches while varying each diagnosis.
      const shortlist = available.slice(0, Math.min(10, available.length));
      const roll = Math.max(0, Math.min(0.999999999, Number(random()) || 0));
      const item = shortlist[Math.floor(roll * shortlist.length)];
      selected.push(item.movie);
      genres.add(item.movie.genre);
    }
    if (selected.length < 3) {
      for (const item of ranked) {
        if (selected.length >= 3) break;
        if (!selected.some(movie => movie.id === item.movie.id)) selected.push(item.movie);
      }
    }
    const favoriteGenres = new Set(favorites.map(favorite => favorite.genre));
    if (favoriteGenres.size && !selected.some(movie => favoriteGenres.has(movie.genre))) {
      const preferred = ranked.find(item => favoriteGenres.has(item.movie.genre) && !selected.some(movie => movie.genre === item.movie.genre));
      if (preferred && selected.length) selected[selected.length - 1] = preferred.movie;
    }
    return selected;
  }

  return { AXES, QUESTIONS: questions, RESULTS: results, MOVIES: movies, FAVORITE_CHOICES: favoriteChoices, scoreAnswers, getResult, recommendMovies, createFavoriteRounds, setFilmPool };
});
