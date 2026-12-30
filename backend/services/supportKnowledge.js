// Stage 30: approved, non-destructive troubleshooting catalogue.
const questions = [
    { id: 'email_scope', text: 'Can you use other approved websites or apps, or is only email affected?' },
    { id: 'email_error', text: 'Does the email application display an error, show Working Offline, or leave messages in the Outbox?' },
    { id: 'access_scope', text: 'Can you sign into other approved company applications, or only this one fails?' },
    { id: 'scope', text: 'Is only your device affected, or are other colleagues affected too?' },
    { id: 'error', text: 'What error message or behaviour do you see? Do not include credentials.' },
    { id: 'connection', text: 'Are other websites or approved network services working?' },
    { id: 'printer', text: 'Does the printer show an error, paper shortage or offline status?' },
    { id: 'change', text: 'Did this start after a recent change, or has it never worked?' },
    { id: 'request', text: 'Which approved application or service do you need, and for what work purpose?' }
];
const articles = [
    { id: 'security', title: 'Suspected security issue', pattern: /phishing|ransomware|malware|suspicious|compromised|unauthori[sz]ed|virus|stolen/i, department: 'Cybersecurity', steps: ['Do not click suspicious links, open attachments or reply.', 'If you suspect compromise, stop using the affected device and contact the Service Desk promptly.', 'Describe what happened without sharing passwords or suspicious files with this assistant.'], questions: ['scope','error'] },
    { id: 'printer', title: 'Printer is not working', pattern: /print|toner|paper jam/i, department: 'Networks', steps: ['Check the printer display, power and paper tray.', 'Confirm you selected the correct approved printer.', 'If the print job is stuck, check its status and report the error.'], questions: ['printer','scope'] },
    { id: 'email', title: 'Email or Outlook issue', pattern: /outlook|e-mail|email|mailbox|outbox|send(?:ing)? mail|receiv(?:e|ing) mail/i, department: 'Applications Development & Support', steps: ['Check whether other approved websites or applications are working.', 'Check the email application status, including Working Offline and the Outbox.', 'Record any error message without sharing the message contents or account credentials.'], questions: ['email_scope','email_error','scope'] },
    { id: 'access', title: 'Account or sign-in issue', pattern: /log.?in|sign.?in|locked out|password|permission|access denied|authentication/i, department: 'Applications Development & Support', steps: ['Confirm you are using the correct approved application and account.', 'Check whether the error affects one application or several.', 'Use your organisation’s approved account recovery process if needed.'], questions: ['access_scope','error','scope'] },
    { id: 'network', title: 'Network or internet connection', pattern: /wi.?fi|network|internet|ethernet|vpn|connectivity|connection|offline/i, department: 'Networks', steps: ['Check that Wi-Fi or the network cable is connected.', 'Try opening another approved website or internal service.', 'Check whether colleagues have the same problem.'], questions: ['connection','scope'] },
    { id: 'database', title: 'Database or data access', pattern: /database|postgres|sql|query failed/i, department: 'Database Management', steps: ['Note the application and exact error message, removing confidential values.', 'Check whether other authorised users have the same problem.', 'Avoid changing database permissions or running repair commands yourself.'], questions: ['error','scope'] },
    { id: 'cloud', title: 'Cloud service access', pattern: /cloud|azure|aws|onedrive|sharepoint/i, department: 'Cloud Services', steps: ['Confirm the approved service address and internet connection.', 'Check the service status through your organisation’s approved channel.', 'Record the error without including account secrets.'], questions: ['error','scope'] },
    { id: 'automation', title: 'Reports or automation', pattern: /dashboard|report|automation|power bi|workflow|analytics/i, department: 'Digital, Data & Automation', steps: ['Check the selected date range or report filters.', 'Confirm whether the expected data is available in the approved source.', 'Record the affected report and time of the issue.'], questions: ['error','scope'] },
    { id: 'application', title: 'Application or software issue', pattern: /app|software|install|excel|word|outlook|login|sign.?in|access|password|permission|crash|email/i, department: 'Applications Development & Support', steps: ['Check that you are using the correct approved application and account.', 'Save your work before closing and reopening the affected application.', 'For access or installation requests, use your organisation’s authorised approval process.'], questions: ['error','change','request'] },
    { id: 'device', title: 'Computer or system issue', pattern: /laptop|computer|desktop|server|boot|screen|slow|keyboard|hardware/i, department: 'Infrastructure & Systems Administration', steps: ['Check power and external connections safely.', 'Save your work before restarting, if your organisation permits it.', 'Record the error or unusual behaviour.'], questions: ['error','scope'] },
    { id: 'general', title: 'General troubleshooting', pattern: /./, department: null, steps: ['Record what you were trying to do and what happened instead.', 'Check if other colleagues are affected.', 'Submit a ticket if the issue continues.'], questions: ['error','scope'] }
];
function selectArticle(issue) {
    return articles.find(a => a.pattern.test(issue)) || articles.at(-1);
}
function localGuidance(issue, answers) {
    const original = selectArticle(issue);
    const combined = selectArticle(issue + ' ' + answers.map(a => a.answer).join(' '));
    // Prefer the original affected service, except newly reported security concerns.
    const article = combined.id === 'security' || original.id === 'general' ? combined : original;
    const used = new Set(answers.map(a => a.question_id));
    const question = answers.length < 2
        ? article.questions.map(id=>questions.find(q=>q.id===id)).find(q=>q && !used.has(q.id))
        : null;
    let assessment = 'Let’s narrow down the issue using safe checks. If it continues, submit a ticket.';
    let steps = article.steps;
    if (article.id === 'email' && answers.some(a => ['email_scope','connection'].includes(a.question_id) && /\b(?:yes|work(?:s|ing)?|only outlook|only email|fine|normally)\b/i.test(a.answer) && !/\b(?:not|no|nothing|none|fail|cannot|can't|down)\b/i.test(a.answer))) {
        assessment = 'Your answer suggests the wider connection may be working. The email application is a more likely starting point; this is not a confirmed diagnosis.';
        steps = article.steps.slice(1);
    }
    if (article.id === 'security') assessment = 'This could be a security incident. Stop interacting with the suspicious item and contact the Service Desk promptly.';
    return { article_id: article.id, question_id: question?.id || 'none', assessment, steps };
}
function localTriage(title, description) {
    const issue = title + ' ' + description;
    const article = selectArticle(issue);
    const request = /\b(install|installation|request|grant|new access|new account|provision|set up)\b/i.test(issue);
    const failure = /\b(fail\w*|broken|not working|down|error|cannot|crash\w*|outage|unable)\b/i.test(issue);
    const outage = /\b(company.wide|site.wide|organisation.wide|organization.wide|all employees|all users|multiple departments|entire office)\b/i.test(issue) && failure;
    const security = article.id === 'security';
    return {
        suggested_type: request && !failure && !security ? 'Service Request' : 'Incident',
        suggested_priority: outage ? 'Critical' : security ? 'High' : request && !failure ? 'Low' : 'Medium',
        department: article.department,
        reason: outage ? 'Reported widespread service interruption; verify impact.' : security ? 'Potential security concern; verify promptly.' : 'Based on reported symptoms or request. Verify impact and routing.',
        source: 'Local'
    };
}
module.exports = { articles, questions, selectArticle, localGuidance, localTriage };
