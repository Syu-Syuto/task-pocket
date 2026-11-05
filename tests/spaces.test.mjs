import test from 'node:test';
import assert from 'node:assert/strict';
import {inSpace,tasksInSpace,taskCounts,selectTasks} from '../model.js';
const tasks=[{id:'legacy',title:'課題',categoryId:'class',status:'todo',due:'',createdAt:1},{id:'idea',spaceId:'ideas',title:'記事のネタ',categoryId:'idea-cat',status:'todo',due:'',createdAt:2},{id:'other',spaceId:'books',title:'本',categoryId:'idea-cat',status:'done',due:'',createdAt:3}];
const categories=[{id:'class',name:'授業'},{id:'idea-cat',name:'記事分類',spaceId:'ideas'}];
test('旧データは変更せず課題へ、新しいスペースは独立して表示する',()=>{
  assert.deepEqual(inSpace(tasks).map(t=>t.id),['legacy']);
  assert.deepEqual(inSpace(tasks,'ideas').map(t=>t.id),['idea']);
  assert.deepEqual(inSpace(categories).map(c=>c.name),['授業']);
});
test('別スペースのカテゴリーは選択候補や分類表示へ混ざらない',()=>{
  assert.equal(tasksInSpace(tasks,categories,'ideas')[0].categoryId,'idea-cat');
  assert.equal(tasksInSpace(tasks,categories,'books')[0].categoryId,'');
});
test('検索と集計は表示中のスペースだけを対象にする',()=>{
  const scope=tasksInSpace(tasks,categories);
  assert.equal(selectTasks(scope,{query:'記事'}).length,0);
  assert.equal(taskCounts(scope).pending,1);
  assert.equal(tasks[2].categoryId,'idea-cat');
});