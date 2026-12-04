'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../source/moyun.single.html'), 'utf8').replace(/\r\n/g, '\n');
const start = source.indexOf('    function buildBudgetedChapterHistory(');
assert.ok(start >= 0);
const end = source.indexOf('\n    }', start);
assert.ok(end > start);
const declaration = source.slice(start, end + 6);

function history(rows, settings = {}) {
  const context = {
    settings: { value: settings },
    cleanNarrativeChapterContent: chapter => chapter.content || '',
    cleanNarrativeChapterSummary: chapter => chapter.summary || '',
    formatSnowwingChapterStoryTimeContext: () => '',
  };
  vm.createContext(context);
  vm.runInContext(declaration, context);
  return context.buildBudgetedChapterHistory(rows);
}

test('前文剧情只包含手写摘要，不包含章节正文', () => {
  const rows = [
    { title: '开端', content: '正文甲唯一标记', summary: '摘要甲唯一标记' },
    { title: '过渡', content: '正文乙唯一标记', summary: '' },
    { title: '转折', content: '正文丙唯一标记', summary: '摘要丙唯一标记' },
  ];
  const result = history(rows);
  assert.match(result.text, /第1章 开端: 摘要甲唯一标记/);
  assert.match(result.text, /第3章 转折: 摘要丙唯一标记/);
  assert.doesNotMatch(result.text, /正文[甲乙丙]唯一标记|第2章 过渡/);
  assert.equal(result.hasSummaryContext, true);
  assert.deepEqual(Array.from(result.missingChapters), [2]);
});

test('手写摘要的修改和删除立即反映在下次上下文中', () => {
  const rows = [{ title: '开端', content: '保留的正文', summary: '旧摘要' }];
  assert.match(history(rows).text, /旧摘要/);
  rows[0].summary = '新摘要';
  assert.match(history(rows).text, /新摘要/);
  rows[0].summary = '';
  const result = history(rows);
  assert.doesNotMatch(result.text, /旧摘要|新摘要|保留的正文|第1章 开端/);
  assert.equal(result.hasSummaryContext, false);
});

test('旧正文选项和字数上限不排除任何已填写的章节摘要', () => {
  const rows = Array.from({ length: 25 }, (_, index) => ({
    title: '章节' + (index + 1),
    content: '正文' + (index + 1),
    summary: '摘要唯一标记' + (index + 1) + '。',
  }));
  const result = history(rows, {
    contextUseFullText: true,
    contextUseChapterSummaries: false,
    contextFullChapters: 0,
    contextHistoryCharLimit: 1,
  });
  for (let number = 1; number <= rows.length; number++) {
    assert.ok(result.text.includes('摘要唯一标记' + number + '。'), String(number));
  }
  assert.doesNotMatch(result.text, /正文\d+/);
});
