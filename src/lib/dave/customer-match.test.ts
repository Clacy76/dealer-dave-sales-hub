import { describe, it, expect } from 'vitest';
import { budgetFromMessage, creditReviewRequired, emptyBudget, illustrativePayment, matchVehicles } from './customer-match';
describe('customer inventory choices',()=>{
  const cars=[{id:'a',title:'Honda Accord',price:24000,color:'Blue',mileage:10000,features:[]},{id:'b',title:'Toyota Camry',price:30000,color:'White',mileage:12000,features:[]},{id:'c',title:'Honda Accord',price:null,color:null,mileage:null,features:[]}];
  it('uses the stated down payment and monthly budget with explicit APR and term',()=>{const b=budgetFromMessage('$400 per month, $3000 down, 0% APR, 60 months',emptyBudget);expect(b).toMatchObject({monthly:400,down:3000,apr:0,months:60,maxPrice:null});expect(illustrativePayment(24000,b)).toBe(350);expect(matchVehicles(cars,b).map(v=>v.id)).toEqual(['a']);});
  it('does not invent financing inputs or prices',()=>{const b=budgetFromMessage('$400 per month, $3000 down',emptyBudget);expect(illustrativePayment(24000,b)).toBeNull();expect(matchVehicles(cars,b)).toEqual([]);});
  it('matches the stated model and color rather than guessing missing colors',()=>{const b=budgetFromMessage('blue Honda Accord',emptyBudget);expect(matchVehicles(cars,b).map(v=>v.id)).toEqual(['a']);});
  it('blocks invalid financial assumptions',()=>{expect(illustrativePayment(24000,{...emptyBudget,down:0,apr:NaN,months:60})).toBeNull();});
  it('routes a stated score below 600 to review, not an automatic rate',()=>{expect(creditReviewRequired(599)).toBe(true);expect(creditReviewRequired(600)).toBe(false);expect(creditReviewRequired(null)).toBe(false);expect(creditReviewRequired(299)).toBe(false);});
});