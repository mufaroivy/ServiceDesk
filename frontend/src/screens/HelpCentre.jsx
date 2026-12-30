'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';
import { searchArticles } from '../utils/helpCentreSearch.mjs';

const EMPTY = { departments: [], categories: [], articles: [] };
const EXAMPLES = ['Printer offline', 'Cannot access Wi-Fi', 'Outlook not sending emails', 'Laptop black screen', 'Suspicious email', 'Power BI dashboard'];
function scrollTo(element) {
    element?.scrollIntoView({ block:'start', behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function reveal(ref) { requestAnimationFrame(()=>scrollTo(ref.current)); }

export default function HelpCentre() {
    const { user } = useAuth();
    const role = user?.active_role || user?.role_name;
    const canSubmit = ['Requester','Service Administrator'].includes(role);
    const [data,setData] = useState(EMPTY);
    const [loading,setLoading] = useState(true);
    const [error,setError] = useState('');
    const [reload,setReload] = useState(0);
    const [input,setInput] = useState('');
    const [query,setQuery] = useState('');
    const [department,setDepartment] = useState('');
    const [selected,setSelected] = useState(null);
    const [solved,setSolved] = useState(false);
    const resultsRef=useRef(null);
    const articleRef=useRef(null);
    const messageRef=useRef(null);
    useEffect(()=>{
        const controller=new AbortController();
        setLoading(true);
        setError('');
        setSelected(null);
        api.get('/tickets/help-centre',{signal:controller.signal})
            .then(response=>{
                if(controller.signal.aborted)return;
                const payload=response.data.data;
                setData({
                    departments:Array.isArray(payload?.departments)?payload.departments:[],
                    categories:Array.isArray(payload?.categories)?payload.categories:[],
                    articles:Array.isArray(payload?.articles)?payload.articles:[]
                });
            })
            .catch(()=>{if(!controller.signal.aborted){setError('Unable to load the Help Centre. Please retry.');setData(EMPTY);}})
            .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
        return ()=>controller.abort();
    },[reload]);
    const matches=useMemo(()=>searchArticles(data.articles,query,department),[data.articles,query,department]);
    const categoryMatches=useMemo(()=>data.categories.filter(c=>!department || String(c.department_id)===department),[data.categories,department]);
    const departmentName=data.departments.find(d=>String(d.department_id)===department)?.department_name;
    function doSearch(value) {
        setInput(value);
        setQuery(value.trim());
        setSelected(null);
        setSolved(false);
        reveal(resultsRef);
    }
    function filterDepartment(value, clear=false) {
        setDepartment(value);
        if(clear){setInput('');setQuery('');}
        setSelected(null);
        setSolved(false);
        reveal(resultsRef);
    }
    function openArticle(article) {
        setSelected(article);
        setSolved(false);
        reveal(articleRef);
    }
    function resolved() {
        setSolved(true);
        reveal(messageRef);
    }

    return (
        <>
            <div className="page-heading mb-4">
                <h2 className="fw-bold">Help Centre</h2>
                <p className="text-secondary mb-0">Find troubleshooting steps by describing what is happening, or browse the IT department guide.</p>
            </div>
            <section className="content-card mb-4">
                <form onSubmit={e=>{e.preventDefault();doSearch(input);}}>
                    <label htmlFor="help-search" className="form-label fw-semibold">What do you need help with?</label>
                    <div className="d-flex flex-column flex-sm-row gap-2">
                        <input id="help-search" type="search" className="form-control" placeholder="e.g. My printer is offline" maxLength={300} value={input} onChange={e=>setInput(e.target.value)}/>
                        <button type="submit" className="btn btn-primary"><i className="bi bi-search me-2" aria-hidden="true"/>Find help</button>
                    </div>
                </form>
                <div className="d-flex flex-wrap gap-2 mt-3">
                    {EXAMPLES.map(example=><button type="button" key={example} className="btn btn-outline-secondary btn-sm" onClick={()=>{setDepartment('');doSearch(example);}}>{example}</button>)}
                </div>
                <small className="d-block text-secondary mt-3">Search uses the published knowledge base and runs in your browser. Do not enter passwords or confidential details.</small>
            </section>
            {loading && <div className="content-card mb-4" role="status">Loading articles and departments...</div>}
            {error && <div className="alert alert-danger" role="alert">{error} <button className="btn btn-outline-danger btn-sm ms-2" onClick={()=>setReload(n=>n+1)}>Retry</button></div>}
            {!loading && !error && <>
                <section ref={resultsRef} style={{scrollMarginTop:24}} className="content-card mb-4">
                    <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2 mb-3">
                        <div>
                            <h3 className="h5 fw-bold mb-1">{query ? 'Search results' : 'Browse troubleshooting articles'}</h3>
                            <div className="small text-secondary" role="status">{matches.length} {matches.length===1?'article':'articles'}{departmentName?' · '+departmentName:''}</div>
                        </div>
                        <div>
                            <label htmlFor="help-department" className="small fw-semibold">Department</label>
                            <select id="help-department" className="form-select" value={department} onChange={e=>filterDepartment(e.target.value)}>
                                <option value="">All departments</option>
                                {data.departments.map(d=><option key={d.department_id} value={String(d.department_id)}>{d.department_name}</option>)}
                            </select>
                        </div>
                    </div>
                    {(query||department) && <button className="btn btn-outline-secondary btn-sm mb-3" type="button" onClick={()=>filterDepartment('',true)}>Clear search and filters</button>}
                    {matches.length===0 ? <div className="alert alert-info mb-0">
                        <p className="fw-semibold mb-1">No matching articles</p>
                        <p>Try a shorter description, choose a different department, or ask the Service Desk for help.</p>
                        {canSubmit && <Link className="btn btn-primary" href="/tickets/new">Submit a ticket</Link>}
                    </div> : <div className="row g-3">
                        {matches.map(article=><div key={article.article_id} className="col-12 col-xl-6">
                            <div className="border rounded p-3 h-100 d-flex flex-column">
                                <div className="small text-secondary mb-2">{article.category_name || 'General help'}</div>
                                <h4 className="h6 fw-bold">{article.title}</h4>
                                {article.department_name && <div className="small text-secondary mb-3">{article.department_name}</div>}
                                <button className="btn btn-outline-primary mt-auto align-self-start" type="button" onClick={()=>openArticle(article)} aria-expanded={selected?.article_id===article.article_id}>View troubleshooting steps <i className="bi bi-arrow-right" aria-hidden="true"/></button>
                            </div>
                        </div>)}
                    </div>}
                </section>
                {selected && <section ref={articleRef} style={{scrollMarginTop:24}} className="content-card mb-4" aria-label="Troubleshooting article">
                    <div className="d-flex justify-content-between flex-wrap gap-2 mb-3">
                        <div>
                            <div className="text-secondary small mb-1">{selected.category_name || 'General help'}</div>
                            <h3 className="h5 fw-bold mb-0">{selected.title}</h3>
                        </div>
                        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={()=>{setSelected(null);reveal(resultsRef);}}>Back to results</button>
                    </div>
                    {selected.department_name && <p className="text-secondary small">Department guide: {selected.department_name}. The Service Administrator decides actual ticket routing.</p>}
                    <ol className="ps-4">
                        {String(selected.content||'').split(/\n+/).map(line=>line.trim()).filter(Boolean).map((line,index)=><li className="mb-2" key={index} style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{line}</li>)}
                    </ol>
                    <div className="d-flex flex-wrap gap-2 mt-4">
                        {canSubmit && <Link className="btn btn-primary" href={{pathname:'/tickets/new',query:{helpArticle:String(selected.article_id)}}}>Still need help — submit a ticket</Link>}
                        <button type="button" className="btn btn-outline-success" onClick={resolved}>Issue resolved</button>
                    </div>
                    {solved && <div ref={messageRef} style={{scrollMarginTop:24}} className="alert alert-success mt-3 mb-0" role="status">Glad the guidance helped. No ticket was submitted.</div>}
                </section>}
                <section className="content-card mb-4" aria-label="IT department guide">
                    <h3 className="h5 fw-bold mb-2">IT department guide</h3>
                    <p className="text-secondary">Find which team typically handles a category. Your actual ticket is routed by the Service Desk.</p>
                    <div className="row g-3">
                        {data.departments.map(d=><div key={d.department_id} className="col-12 col-xl-6">
                            <div className="border rounded p-3 h-100 d-flex flex-column">
                                <h4 className="h6 fw-bold">{d.department_name}</h4>
                                <p className="small text-secondary" style={{whiteSpace:'pre-line'}}>{d.description}</p>
                                <div className="d-flex flex-wrap gap-1 mb-3">
                                    {data.categories.filter(c=>String(c.department_id)===String(d.department_id)).map(c=><span className="badge bg-light text-dark border text-wrap text-start" key={c.category_id}>{c.category_name}</span>)}
                                </div>
                                <button type="button" className="btn btn-outline-primary btn-sm align-self-start mt-auto" onClick={()=>filterDepartment(String(d.department_id),true)}>View department articles</button>
                            </div>
                        </div>)}
                    </div>
                    <h4 className="h6 fw-bold mt-4">Category reference {departmentName?'— '+departmentName:''}</h4>
                    <div className="table-responsive">
                        <table className="table align-middle mb-0">
                            <thead><tr><th scope="col">Category</th><th scope="col">Typical issue</th><th scope="col">Department</th></tr></thead>
                            <tbody>{categoryMatches.map(c=><tr key={c.category_id}><td>{c.category_name}</td><td>{c.description || 'Ask the Service Desk'}</td><td>{c.department_name || 'Service Desk review'}</td></tr>)}</tbody>
                        </table>
                    </div>
                </section>
            </>}
            {canSubmit && <section className="content-card">
                <h3 className="h5 fw-bold">Still need assistance?</h3>
                <p className="text-secondary">Submit a ticket and the Service Desk will review your issue.</p>
                <Link className="btn btn-primary" href="/tickets/new"><i className="bi bi-plus-circle me-2" aria-hidden="true"/>New ticket</Link>
            </section>}
        </>
    );
}
