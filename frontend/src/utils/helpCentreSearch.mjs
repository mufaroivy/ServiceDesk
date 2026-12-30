// Local relevance ranking: no search text is sent to Gemini or the API.
const STOP = new Set('a an the my i me is are am was were be been it its this that these those can cannot cant could would should not no do does did to for of in on at with without and or but have has had get getting please help issue issues problem problems work working works fix error errors need want request'.split(' '));
export function normalize(value) {
    return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
        .toLowerCase().replace(/wi[\s-]?fi/g,'wifi').replace(/can['’]t/g,'cannot')
        .replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');
}
const tokens = value => [...new Set(normalize(value).split(' ').filter(t=>t.length>1 && !STOP.has(t)))];
const contains = (text, phrase) => (' '+text+' ').includes(' '+phrase+' ');

export function searchArticles(articles, query, departmentId = '') {
    const q = normalize(query);
    const words = tokens(q);
    const filtered = articles.filter(a=>!departmentId || String(a.department_id)===String(departmentId));
    if (!q) return [...filtered];
    if (words.length === 0) return [];
    return filtered.map((article, index)=>{
        const title=normalize(article.title);
        const category=normalize(article.category_name);
        const department=normalize(article.department_name);
        const tags=(Array.isArray(article.symptoms)?article.symptoms:[]).map(normalize).filter(Boolean);
        const body=normalize(article.content);
        const tagWords=new Set(tags.flatMap(tokens));
        let score=0;
        // An actual symptom phrase match outranks isolated generic words.
        for (const tag of tags) {
            if (contains(q,tag)) score+=Math.min(40,8+tokens(tag).length*9);
        }
        if (contains(title,q) || contains(category,q)) score+=20;
        if (contains(department,q)) score+=14;
        let relevant=0;
        for (const word of words) {
            if (tagWords.has(word)) {score+=9;relevant++;}
            else if (contains(title,word) || contains(category,word)) {score+=7;relevant++;}
            else if (contains(department,word)) {score+=4;relevant++;}
            else if (contains(body,word)) score+=1;
        }
        // A mention found solely in generic article instructions is not enough.
        return { article, index, score:relevant ? score : 0 };
    }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.article);
}
