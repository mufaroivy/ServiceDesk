import assert from 'node:assert/strict';
import { searchArticles,normalize } from '../frontend/src/utils/helpCentreSearch.mjs';
const articles=[
 {article_id:1,title:'Printer is offline or not printing',category_name:'Printer Issues',department_id:2,department_name:'Networks',symptoms:['printer offline','cannot print','paper jam'],content:'Check the display.'},
 {article_id:2,title:'Laptop will not start or has a black screen',category_name:'Laptop Issues',department_id:2,department_name:'Networks',symptoms:['laptop black screen','laptop not turning on','no display'],content:'Check power.'},
 {article_id:3,title:'Wi-Fi disconnects or cannot connect',category_name:'Wi-Fi Issues',department_id:2,department_name:'Networks',symptoms:['wifi','wifi disconnects','wireless connection'],content:'Check network.'},
 {article_id:4,title:'Outlook email, Teams or Microsoft 365 problem',category_name:'Microsoft 365 Issues',department_id:6,department_name:'Cloud Services',symptoms:['outlook','email not sending','cannot send email','outbox'],content:'Check approved network access.'},
 {article_id:5,title:'Received a suspicious or phishing email',category_name:'Phishing Emails',department_id:4,department_name:'Cybersecurity',symptoms:['suspicious email','phishing','suspicious link'],content:'Do not click.'},
 {article_id:6,title:'Dashboard or Power BI report problem or request',category_name:'Dashboard Development',department_id:7,department_name:'Digital, Data & Automation',symptoms:['power bi','dashboard','report not loading'],content:'Check date range.'},
 {article_id:7,title:'An application crashes, freezes or shows errors',category_name:'Application Errors',department_id:1,department_name:'Applications Development & Support',symptoms:['app crashes','excel crashes','software error'],content:'Check error.'},
 {article_id:8,title:'Database connection or query error',category_name:'Database Errors',department_id:5,department_name:'Database Management',symptoms:['sql error','database timeout','query failed'],content:'Report error.'}
];
const top=q=>searchArticles(articles,q)[0]?.article_id;
assert.equal(top('My printer is offline'),1);
assert.equal(top('Laptop black screen'),2);
assert.equal(top('Wi-Fi keeps disconnecting'),3);
assert.equal(top('Outlook cannot send email'),4);
assert.equal(top('Suspicious email'),5);
assert.equal(top('Power BI dashboard'),6);
assert.equal(top('Excel crashes'),7);
assert.equal(top('SQL error'),8);
assert.equal(top('I can connect to wifi but Outlook cannot send email'),4);
assert.equal(searchArticles(articles,'randomxyz').length,0);
assert.equal(searchArticles(articles,'not working').length,0);
assert.equal(searchArticles(articles,'','2').length,3);
assert.equal(searchArticles(articles,'Outlook','2').length,0);
assert.equal(searchArticles(articles,'').length,8);
assert.equal(normalize('WI-FI'), 'wifi');
assert.equal(top("can't print on printer"),1);
console.log('PASS: symptom ranking, multi-symptom ranking, role-independent filters, no-match and browse tests.');
