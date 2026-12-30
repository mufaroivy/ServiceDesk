// Run from the backend directory: node scripts\testGemini.js
require('dotenv').config();
const { generateJson } = require('../services/geminiSupportService');
(async()=>{
    console.log('AI enabled:', process.env.AI_ENABLED === 'true');
    console.log('Key configured:', !!process.env.GEMINI_API_KEY);
    console.log('Primary model:', process.env.GEMINI_MODEL || '(not set)');
    console.log('Backup model:', process.env.GEMINI_FALLBACK_MODEL || '(not set)');
    const started = Date.now();
    const result = await generateJson('diagnostic', true,
        'Fictional example: an office printer displays Offline.',
        'Classify this fictional issue in a single short category.',
        {type:'object',properties:{category:{type:'string'}},required:['category']});
    console.log('Result:', result.status);
    console.log('Model used:', result.model || '(none)');
    console.log('Duration:', Date.now()-started, 'ms');
    if (result.data && typeof result.data.category === 'string') console.log('PASS: Online structured response received.');
    else {
        console.log('FAIL: Online response unavailable or invalid. See status above.');
        process.exitCode=1;
    }
})().catch(()=>{console.log('Diagnostic failed. Check backend configuration.');process.exitCode=1;});
