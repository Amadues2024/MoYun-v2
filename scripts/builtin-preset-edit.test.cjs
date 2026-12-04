'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '..', 'source', 'moyun.single.html'), 'utf8');

function section(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `源码区段不存在：${start}`);
  return source.slice(from, to);
}

function createHarness() {
  let saved = null;
  let saveCount = 0;
  const ctx = {
    console,
    Vue: { reactive: value => value },
    ref: value => ({ value }),
    computed: fn => ({ get value() { return fn(); } }),
    isSnowwingPresetLocked: () => false,
    showToast: () => {},
    saveDataNow: () => {
      saveCount++;
      saved = JSON.parse(JSON.stringify(ctx.api.promptPresets.value));
      return Promise.resolve(true);
    }
  };
  vm.runInNewContext([
    section('    const BUILTIN_PROMPT_PRESETS = Object.freeze([', '    /* ---- 新预设组装纯 helper'),
    section('    /* ---- 新预设组装纯 helper', '    /* ═══ 新预设 UI'),
    section('    const PROMPT_PRESET_NSFW_NAME =', '    function deletePromptPresetItem('),
    'globalThis.api = { BUILTIN_PROMPT_PRESETS, promptPresets, syncBuiltinPromptPresets, buildHostPresetSystemSections, canEditPromptPresetContent, openPromptPresetEditor, promptPresetEditor, promptPresetEditorModalTitle, savePromptPresetEditor };'
  ].join('\n'), ctx);
  return { api: ctx.api, getSaved: () => saved, getSaveCount: () => saveCount };
}

test('内置预设正文可编辑，保存后重新加载仍保留修改和空内容', () => {
  const harness = createHarness();
  const { api } = harness;
  api.promptPresets.value = api.syncBuiltinPromptPresets([], 'third');
  const item = api.promptPresets.value.find(row => row.name === '防重复');
  assert.ok(item);
  assert.equal(api.canEditPromptPresetContent(item), true);

  api.openPromptPresetEditor(item);
  assert.equal(api.promptPresetEditorModalTitle.value, '编辑内置预设');
  assert.equal(api.promptPresetEditor.isBuiltin, true);
  assert.equal(api.promptPresetEditor.nameReadonly, true);
  assert.equal(api.promptPresetEditor.roleReadonly, true);
  api.promptPresetEditor.content = '我自己的中文写作规则';
  api.savePromptPresetEditor();
  assert.equal(harness.getSaveCount(), 1);
  assert.equal(item.content, '我自己的中文写作规则');
  api.promptPresets.value = api.syncBuiltinPromptPresets(harness.getSaved(), 'third');
  assert.equal(api.promptPresets.value.find(row => row.name === '防重复').content, '我自己的中文写作规则');
  assert.ok(api.buildHostPresetSystemSections(api.promptPresets.value).includes('我自己的中文写作规则'));

  api.openPromptPresetEditor(api.promptPresets.value.find(row => row.name === '防重复'));
  api.promptPresetEditor.content = '';
  api.savePromptPresetEditor();
  api.promptPresets.value = api.syncBuiltinPromptPresets(harness.getSaved(), 'third');
  assert.equal(api.promptPresets.value.find(row => row.name === '防重复').content, '');
  assert.equal(api.buildHostPresetSystemSections(api.promptPresets.value).includes('我自己的中文写作规则'), false);
});

test('同步保留内置正文及名称顺序，并保持内置角色固定', () => {
  const { api } = createHarness();
  const list = api.syncBuiltinPromptPresets([
    { name: '禁止规则', content: '我的新规则', enabled: false, role: 'assistant' }
  ], 'third');
  assert.equal(list[0].name, '小说续写模式');
  const item = list.find(row => row.name === '禁止规则');
  assert.equal(item.content, '我的新规则');
  assert.equal(item.enabled, false);
  assert.equal(item.role, 'system');
  assert.equal(api.syncBuiltinPromptPresets(list, 'third').find(row => row.name === '禁止规则').content, '我的新规则');
});

test('内置编辑界面提供可输入正文和保存按钮', () => {
  const textarea = source.match(/<textarea id="prompt-preset-content-input"[^>]*>/);
  assert.ok(textarea);
  assert.equal(textarea[0].includes(':readonly='), false);
  assert.ok(source.includes("if (promptPresetEditor.isBuiltin) return '编辑内置预设';"));
});
