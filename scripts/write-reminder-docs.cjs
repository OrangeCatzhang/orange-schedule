const fs = require('node:fs');
const path = require('node:path');
const zh = require('../src/reminder-classics.json');
const en = require('../src/reminder-classics.en.json');
const root = path.resolve(__dirname,'..');
const sections = new Map([
  [1,['原有名句与诗词','Original selection']],
  [121,['从《诗经》到南北朝','Early poetry, philosophy and prose']],
  [188,['初唐与盛唐山水','Early and High Tang landscapes']],
  [233,['李白与杜甫','Li Bai and Du Fu']],
  [278,['唐诗与散文','More Tang poetry and prose']],
  [320,['宋代至清代','From Song to Qing']]
]);

function catalog(language) {
  const english=language==='en';
  const entries=english?en:zh;
  const lines=english?[
    '[Project home](../README.en.md) · [简体中文](reminder-copy.md)',
    '',
    '# Orange Schedule quotations',
    '',
    'The collection contains '+entries.length+' selections. Choose **Another quote** in **Reminders** to read without opening a new window or sending a notification. Each cycle resumes after restarting or changing language.',
    '',
    'These English renderings were written for the app. The links open Chinese source texts on Wikisource. The numbers match the Chinese catalog. Some editions differ in wording and punctuation.',
  ]:[
    '[返回项目首页](../README.md) · [English](reminder-copy.en.md)',
    '',
    '# 橙子日程名句提醒库',
    '',
    '共 '+entries.length+' 条。打开「提醒中心」点击「换一句」，即可安静阅读。每轮随机展示且不重复，重启和切换语言后继续轮换。原有 120 条的编号和进度保留。',
    '',
    '点击篇名可查看维基文库原文。中文采用简体字和现代标点，底本或异文可能有用字差异。英文为本项目根据中文原文翻译或意译，中英文编号相同。',
  ];
  entries.forEach((item,i)=>{
    if(item.id!==zh[i].id||item.url!==zh[i].url)throw Error('Source mismatch: '+item.id);
    if(sections.has(i+1)){
      lines.push('', '## '+sections.get(i+1)[english?1:0], '',
        english?'| No. | English rendering | Source |':'| 编号 | 名句 | 作者与出处 |','| --- | --- | --- |');
    }
    const link=item.url.replaceAll('(','%28').replaceAll(')','%29').replaceAll(' ','%20');
    lines.push('| '+(i+1)+' | '+item.text+' | ['+item.source+']('+link+') |');
  });
  return lines.join('\n')+'\n';
}
if(require.main===module){
  for(const language of ['zh-CN','en']){
    const file=path.join(root,'docs',language==='en'?'reminder-copy.en.md':'reminder-copy.md');
    fs.writeFileSync(file,catalog(language),'utf8');
  }
}
module.exports={catalog};
