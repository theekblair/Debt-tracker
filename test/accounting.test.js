import test from 'node:test';
import assert from 'node:assert/strict';
import { accountSummary } from '../src/accounting.js';
const a = {id:'a',due:'2026-12-30'};
const calc = (transactions, account=a) => accountSummary(account,transactions,'2026-12-30','2027-01-02');
test('credit and partial repayment',()=>{
 assert.deepEqual(calc([{account:'a',type:'credit',amount:100000},{account:'a',type:'payment',amount:25000},{account:'b',type:'credit',amount:90000}]),{credit:100000,paid:25000,balance:75000,status:'Due Soon'});
});
test('full repayment clears account',()=>assert.equal(calc([{account:'a',type:'credit',amount:100},{account:'a',type:'payment',amount:100}]).status,'Cleared'));
test('overdue and active dates',()=>{
 const t=[{account:'a',type:'credit',amount:100}];
 assert.equal(calc(t,{id:'a',due:'2026-12-29'}).status,'Overdue');
 assert.equal(calc(t,{id:'a',due:'2027-01-03'}).status,'Active');
});
