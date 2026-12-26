// Miu's AI notes (the card under the window on the summary page), answered by DeepSeek.
//
// Switch it on: put the API key in js/secret.js —  export const DEEPSEEK_API_KEY = 'sk-…';
// That file is in .gitignore and build.py leaves it out of dist, so the key stays on this computer and never
// reaches GitHub. Without it (a fresh clone, the double-clicked dist file) the button stays locked.
//
// What the model is given — and nothing else:
//   1. RULES below, which tell it to answer from the records alone;
//   2. the recorded sessions of the chosen period, built by recordsForAI() in summary.js
//      (task name, its tags, date, start, end, minutes, your one-line note, the totals that follow from them,
//      and each day's one most important thing with whether it was stamped done);
//   3. the question you typed (or, with the line left empty, a request for a short summary).
// No web search, no tools, no chat history, nothing else from this device. The request is plain text in, text out.
// The rules can't stop a model from knowing things in general, so they also tell it to say so when the
// records don't hold the answer rather than fill the gap.
//
// Checked against the live API on 2026-11-11: the key is accepted, calls straight from a browser page are allowed
// (CORS answers for http://localhost:8420), and the model name comes from DeepSeek's own list.
import { DEEPSEEK_MODEL, DEEPSEEK_URL } from './config.js';

let KEY = '';
// resolves once the key file has been looked for (found or not)
export const aiLoaded = import('./secret.js').then(m => { KEY = m.DEEPSEEK_API_KEY || ''; }, () => {});

const RULES = `你是 Miu，住在一本时间手帐里的猫，用简短、口语化的中文回答主人。
你只能依据下面提供的「记录」作答：那是主人在这段时间里亲手记下的全部活动（任务名、标签、日期、起止时间、分钟数、主人写的一句话备注），
以及每天写下的「最重要的一件事」和它有没有做到。
规则：
1. 不使用记录以外的任何信息：不引用外部知识、统计数据、常识性建议或你对主人的任何猜测。
2. 记录里找不到答案时，直接说「记录里没有」，不要编造，也不要用一般经验补充。
3. 提到数字时要能从记录里算出来；时长用「几小时几分」。
4. 回答不超过四句话。不要列清单，不要反问。`;

export const aiReady = () => !!KEY;
// what Miu says when DeepSeek turns the request down
const REFUSED = { 401: 'DeepSeek 不认这个 key。', 402: 'DeepSeek 账户里没有余额了。', 429: '问得太快了，等一下再问。' };

// question: what the user typed ('' = a summary). records: the object from recordsForAI().
export async function askMiu(question, records){
  if (!aiReady()) throw new Error('no API key');
  const ask = question || '用两三句话总结这段时间：做得最稳的是什么，时间主要花在哪里。';
  const res = await fetch(DEEPSEEK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL, temperature: 0.2, stream: false,
      messages: [
        { role: 'system', content: RULES },
        { role: 'user', content: '记录（JSON）：\n' + JSON.stringify(records) + '\n\n问题：' + ask },
      ],
    }),
  });
  if (!res.ok){ const e = new Error('DeepSeek answered ' + res.status); e.say = REFUSED[res.status]; throw e; }
  const data = await res.json();
  return ((data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '').trim() || '记录里没有。';
}
