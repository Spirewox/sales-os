import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as db from './data';
import { askInThread, createAskStore, getThread, listThreads, mockAskAnswer, updateThread } from './ask';

const all = { inRange: () => true, inScope: () => true };
const admin = { id: 'admin', name: 'Admin', permissions: ['view_analytics', 'view_sales', 'view_sales_costs'], isAdmin: true };
const manager = { id: 'mgr', name: 'Manager', permissions: ['view_analytics', 'view_sales'], isAdmin: false };
const now = '2026-12-02T10:00:00.000Z';

describe('mock Ask', () => {
  it('answers with text, key figures, a chart and a table', () => {
    const res = mockAskAnswer(db, 'Tell me about sales os so far', admin, all);
    assert.equal(res.ok, true);
    assert.deepEqual(res.blocks?.map((b) => b.type), ['text', 'kpis', 'chart', 'table']);
    assert.ok((res.steps ?? []).length > 0);
  });

  it('gives a cost question the same neutral reply as any unanswerable one, without the switch', () => {
    const res = mockAskAnswer(db, 'What is my gross profit?', manager, all);
    assert.equal(res.ok, false);
    assert.doesNotMatch(JSON.stringify(res), /role|permission|not allowed|restricted/i);
  });

  it('keeps questions in threads, private to the asker except for admins', () => {
    const store = createAskStore();
    const first = askInThread(store, db, manager, { question: 'Revenue by product' }, all, now);
    askInThread(store, db, manager, { question: 'And by week?', thread_id: first.thread_id }, all, now);
    assert.equal(getThread(store, manager, first.thread_id!)?.turns.length, 2);
    assert.equal(listThreads(store, manager, new URLSearchParams())?.length, 1);
    // Another person's thread id starts a new thread instead of adding to it.
    const other = askInThread(store, db, admin, { question: 'Hi', thread_id: first.thread_id }, all, now);
    assert.notEqual(other.thread_id, first.thread_id);
    assert.equal(listThreads(store, manager, new URLSearchParams('all=true')), null);
    assert.equal(listThreads(store, admin, new URLSearchParams('all=true'))?.length, 2);
    assert.equal(getThread(store, admin, first.thread_id!)?.mine, false);
    assert.equal(updateThread(store, admin, first.thread_id!, { archived: true }), null);
    assert.equal(updateThread(store, manager, first.thread_id!, { archived: true })?.archived, true);
    assert.equal(listThreads(store, manager, new URLSearchParams('archived=true'))?.length, 1);
  });
});
