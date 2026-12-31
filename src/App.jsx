import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import Chat from './Chat';
import Finance from './Finance';
import Performance from './Performance';
import History from './History';
import Files from './Files';
import Proposals from './Proposals';
import {
  Activity, Bell, CalendarDays, Check, ChevronDown, CircleHelp, ClipboardList,
  Clock3, Command, LayoutDashboard, LogOut, Menu, Plus, Search, Settings,
  Users, X, ArrowRight, AlertCircle, CheckCircle2, LoaderCircle, MessageCircle, TrendingUp, History as HistoryIcon, FolderOpen, Wallet
} from 'lucide-react';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }) : null;

const columns = [
  { id: 'todo', title: 'A fazer', color: 'gray' },
  { id: 'in_progress', title: 'Em andamento', color: 'blue' },
  { id: 'review', title: 'Em revisão', color: 'purple' },
  { id: 'done', title: 'Concluído', color: 'green' },
];
const departments = ['Vexlor.IA', 'Vexlor.Growth', 'Vexlor.Digital', 'Vexlor.Analista'];
const priorities = { low: 'Baixa', medium: 'Média', high: 'Alta', urgent: 'Urgente' };
const dateLabel = (value) => value ? new Date(value + 'T12:00:00').toLocaleDateString('pt-BR') : 'Sem prazo';

export default function App() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [showEntry, setShowEntry] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginDepartment, setLoginDepartment] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [page, setPage] = useState('board');
  const [tasks, setTasks] = useState([]);
  const [clients, setClients] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [teamChatUnread, setTeamChatUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [showClientForm, setShowClientForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [taskForm, setTaskForm] = useState({ title: '', description: '', department: 'Vexlor.IA', status: 'todo', priority: 'medium', deadline: '', assigned_to: '' });
  const [clientForm, setClientForm] = useState({ name: '', company: '', email: '', phone: '', request_description: '' });

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) setShowEntry(true);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => { if (session) loadData(); }, [session]);

  useEffect(() => {
    if (!showEntry) return;
    const timer = window.setTimeout(() => setShowEntry(false), 3000);
    return () => window.clearTimeout(timer);
  }, [showEntry]);

  async function signIn(event) {
    event.preventDefault();
    if (!supabase) return;
    setAuthLoading(true); setAuthError('');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthError(error.message);
      setAuthLoading(false);
      return;
    }
    const { data: profile, error: profileError } = await supabase
      .from('profiles').select('full_name, department').eq('id', data.user.id).single();
    if (profileError || !profile?.department) {
      await supabase.auth.signOut();
      setAuthError('Esta conta ainda não possui um setor cadastrado. Peça ao administrador para atualizar o perfil no Supabase.');
    } else if (profile.department !== loginDepartment) {
      await supabase.auth.signOut();
      setAuthError('O setor selecionado não corresponde ao setor cadastrado nesta conta. Selecione ' + profile.department + '.');
    }
    setEmail(''); setPassword('');
    setAuthLoading(false);
  }

  async function signOut() { await supabase?.auth.signOut(); setTasks([]); setClients([]); }

  async function loadData() {
    setLoading(true); setError('');
    const [taskResult, clientResult, profileResult] = await Promise.all([
      supabase.from('tasks').select('*, profiles:assigned_to(full_name)').order('created_at', { ascending: false }),
      supabase.from('clients').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, full_name, department').order('full_name')
    ]);
    const firstError = taskResult.error || clientResult.error || profileResult.error;
    if (firstError) setError(firstError.message);
    if (taskResult.data) setTasks(taskResult.data);
    if (clientResult.data) setClients(clientResult.data);
    if (profileResult.data) setProfiles(profileResult.data);
    setLoading(false);
  }

  async function saveTask(event) {
    event.preventDefault(); setSaving(true); setError('');
    const payload = { ...taskForm, assigned_to: taskForm.assigned_to || null, deadline: taskForm.deadline || null, created_by: session.user.id };
    const { error } = await supabase.from('tasks').insert(payload);
    if (error) setError(error.message);
    else { setShowTaskForm(false); setTaskForm({ title: '', description: '', department: 'Vexlor.IA', status: 'todo', priority: 'medium', deadline: '', assigned_to: '' }); await loadData(); }
    setSaving(false);
  }

  async function moveTask(task, status) {
    const { error } = await supabase.from('tasks').update({ status }).eq('id', task.id);
    if (error) setError(error.message); else await loadData();
  }

  async function saveClient(event) {
    event.preventDefault(); setSaving(true); setError('');
    const { error } = await supabase.from('clients').insert(clientForm);
    if (error) setError(error.message);
    else { setShowClientForm(false); setClientForm({ name: '', company: '', email: '', phone: '', request_description: '' }); await loadData(); }
    setSaving(false);
  }

  const filteredTasks = useMemo(() => tasks.filter(task =>
    (task.title + ' ' + (task.description || '') + ' ' + (task.department || '')).toLowerCase().includes(search.toLowerCase())
  ), [tasks, search]);
  const counts = {
    total: tasks.length,
    active: tasks.filter(t => t.status !== 'done').length,
    done: tasks.filter(t => t.status === 'done').length,
    overdue: tasks.filter(t => t.deadline && t.status !== 'done' && new Date(t.deadline + 'T23:59:59') < new Date()).length
  };

  if (!authReady) return <div className="center-screen"><LoaderCircle className="spin" /> Carregando Vexlor Workspace...</div>;

  if (!supabase) return <div className="center-screen"><div className="setup-card"><img className="brand-logo setup-brand-logo" src={`${import.meta.env.BASE_URL}vexlor-logo.svg?v=3`} alt="Vexlor Labs" /><p className="eyebrow">CONFIGURAÇÃO NECESSÁRIA</p><h1>Conecte o seu banco de dados</h1><p>O projeto já está preparado. Falta adicionar a URL e a chave pública do projeto Supabase nas variáveis de ambiente da hospedagem.</p><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_ANON_KEY</code><p className="muted small">Nunca coloque a chave service_role no navegador.</p></div></div>;

  if (!session) return <div className="login-screen"><div className="login-art"><div className="orb orb-one"/><div className="orb orb-two"/><div className="login-brand"><img className="brand-logo login-brand-logo" src={`${import.meta.env.BASE_URL}vexlor-logo.svg?v=3`} alt="Vexlor Labs" /></div><div className="login-copy"><p className="eyebrow">WORKSPACE / 001</p><h1>Organize o trabalho.<br/><span>Construa o futuro.</span></h1><p>Projetos, pessoas e ideias em um só lugar.</p></div><div className="login-foot">TECHNOLOGY. CREATIVITY. GROWTH.</div></div><div className="login-panel"><form className="login-form" onSubmit={signIn} autoComplete="off"><p className="eyebrow">ÁREA RESTRITA</p><h2>Bem-vindo de volta</h2><p className="muted">Entre com seu e-mail e senha para continuar.</p><label>E-mail<input type="email" name="vexlor-login-user" autoComplete="off" value={email} onChange={e=>setEmail(e.target.value)} placeholder="seu@email.com" required /></label><label>Setor<select value={loginDepartment} onChange={e=>setLoginDepartment(e.target.value)} required><option value="" disabled>Selecione seu setor</option>{departments.map(department=><option key={department} value={department}>{department}</option>)}</select></label><label>Senha<input type="password" name="vexlor-login-pass" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Sua senha" required /></label>{authError && <div className="alert error"><AlertCircle size={16}/>{authError}</div>}<button className="primary full" disabled={authLoading}>{authLoading ? 'Entrando...' : 'Entrar'} <ArrowRight size={17}/></button><p className="muted tiny">Acesso exclusivo aos integrantes da Vexlor.labs.</p></form></div></div>;

  if (session && showEntry) return <LoginTransition />;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="sidebar-brand"><img className="brand-logo sidebar-brand-logo" src={`${import.meta.env.BASE_URL}vexlor-logo.svg?v=3`} alt="Vexlor Labs" /><small>WORKSPACE</small></div>
      <div className="workspace-label">ESPAÇO DE TRABALHO <ChevronDown size={14}/></div>
      <nav>
        <button className={page==='overview'?'nav-item active':'nav-item'} onClick={()=>setPage('overview')}><LayoutDashboard size={18}/> Visão geral</button>
        <button className={page==='board'?'nav-item active':'nav-item'} onClick={()=>setPage('board')}><ClipboardList size={18}/> Quadro de tarefas</button>
        <button className={page==='proposals'?'nav-item active':'nav-item'} onClick={()=>setPage('proposals')}><CalendarDays size={18}/> Propostas em análise</button>
        <button className={page==='clients'?'nav-item active':'nav-item'} onClick={()=>setPage('clients')}><Users size={18}/> Clientes <span className="nav-count">{clients.length}</span></button>
        <button className={page==='chat'?'nav-item active':'nav-item'} onClick={()=>{setPage('chat');setTeamChatUnread(0);}}><MessageCircle size={18}/> Chat da equipe {teamChatUnread>0 && <span className="notification-count nav-chat-count">{teamChatUnread>99?'99+':teamChatUnread}</span>}</button>
        <button className={page==='performance'?'nav-item active':'nav-item'} onClick={()=>setPage('performance')}><TrendingUp size={18}/> Desempenho</button>
        <button className={page==='history'?'nav-item active':'nav-item'} onClick={()=>setPage('history')}><HistoryIcon size={18}/> Histórico</button>
        <button className={page==='files'?'nav-item active':'nav-item'} onClick={()=>setPage('files')}><FolderOpen size={18}/> Arquivos</button>
        <button className={page==='finance'?'nav-item active':'nav-item'} onClick={()=>setPage('finance')}><Wallet size={18}/> Financeiro</button>
      </nav>
      <div className="sidebar-bottom"><div className="help-line"><CircleHelp size={16}/> Central de ajuda</div><button className="nav-item" onClick={signOut}><LogOut size={18}/> Sair da conta</button><div className="user-mini"><div className="avatar">{(session.user.email || 'V').slice(0,1).toUpperCase()}</div><div><strong>{session.user.email}</strong><small>Integrante</small></div></div></div>
    </aside>
    <main className="main-content">
      <header className="topbar"><div><img className="brand-logo topbar-brand-logo" src={`${import.meta.env.BASE_URL}vexlor-logo.svg?v=3`} alt="Vexlor Labs" /><h1>{{board:'Quadro de tarefas',proposals:'Propostas em análise',clients:'Clientes',chat:'Chat da equipe',performance:'Desempenho',history:'Histórico de atividades',files:'Central de arquivos',finance:'Financeiro',overview:'Visão geral'}[page] || 'Visão geral'}</h1></div><div className="top-actions"><div className="search-box"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar tarefas..." /></div><ChatNotifications supabase={supabase} session={session} onOpenChat={() => {setPage("chat");setTeamChatUnread(0);}} onUnreadChange={setTeamChatUnread} /><button className="avatar" title="Sair" onClick={signOut}>{(session.user.email || 'V').slice(0,1).toUpperCase()}</button></div></header>
      <div key={page} className="page-transition">
      {error && <div className="alert error page-alert"><AlertCircle size={16}/>{error}<button onClick={()=>setError('')}><X size={15}/></button></div>}
      {page==='overview' && <><section className="welcome-row"><div><p className="eyebrow">PAINEL DE CONTROLE</p><h2>Olá, equipe Vexlor<span className="brand-dot">.</span></h2><p className="muted">Aqui está o resumo das atividades da empresa.</p></div><button className="primary" onClick={()=>setShowTaskForm(true)}><Plus size={17}/> Nova tarefa</button></section><section className="stats-grid"><Stat icon={<ClipboardList/>} label="Total de tarefas" value={counts.total}/><Stat icon={<Activity/>} label="Em aberto" value={counts.active}/><Stat icon={<CheckCircle2/>} label="Concluídas" value={counts.done}/><Stat icon={<Clock3/>} label="Atrasadas" value={counts.overdue}/></section><section className="panel"><div className="panel-heading"><div><h3>Atividades recentes</h3><p className="muted">Últimas tarefas cadastradas.</p></div><button className="text-button" onClick={()=>setPage('board')}>Ver quadro <ArrowRight size={15}/></button></div><TaskList tasks={filteredTasks.slice(0,6)} profiles={profiles}/></section></>}
      {page==='board' && <><div className="section-toolbar"><div><p className="muted">Acompanhe o andamento de cada entrega.</p></div><button className="primary" onClick={()=>setShowTaskForm(true)}><Plus size={17}/> Nova tarefa</button></div><div className="kanban">{columns.map(col=><section className="kanban-column" key={col.id}><div className="column-heading"><span className={'status-dot '+col.color}/><h3>{col.title}</h3><span className="column-count">{filteredTasks.filter(t=>t.status===col.id).length}</span></div><div className="task-stack">{filteredTasks.filter(t=>t.status===col.id).map(task=><TaskCard key={task.id} task={task} onMove={moveTask} />)}{filteredTasks.filter(t=>t.status===col.id).length===0 && <div className="empty-column">Nenhuma tarefa aqui.</div>}</div></section>)}</div></>}
      {page==='chat' && <Chat supabase={supabase} session={session}/>}
      {page==='proposals' && <Proposals supabase={supabase} session={session} profiles={profiles} onTaskCreated={loadData}/>}
      {page==='performance' && <Performance tasks={tasks}/>}
      {page==='history' && <History supabase={supabase}/>}
      {page==='files' && <Files supabase={supabase} session={session}/>}
      {page==='finance' && <Finance supabase={supabase} session={session}/>}
      {page==='clients' && <><div className="section-toolbar"><p className="muted">Organize os contatos e as solicitações recebidas.</p><button className="primary" onClick={()=>setShowClientForm(true)}><Plus size={17}/> Novo cliente</button></div><div className="client-grid">{clients.map(client=><article className="client-card" key={client.id}><div className="client-icon"><Users/></div><h3>{client.name}</h3><p className="muted">{client.company || 'Empresa não informada'}</p>{client.email && <p>{client.email}</p>}{client.phone && <p>{client.phone}</p>}{client.request_description && <div className="request-box">{client.request_description}</div>}</article>)}{clients.length===0 && <div className="empty-state">Nenhum cliente cadastrado ainda.</div>}</div></>}
      {loading && <div className="loading-line"><LoaderCircle className="spin" size={16}/> Atualizando dados...</div>}
      </div>
    </main>
    {showTaskForm && <Modal title="Nova tarefa" onClose={()=>setShowTaskForm(false)}><form className="data-form" onSubmit={saveTask}><label>Nome da tarefa<input required value={taskForm.title} onChange={e=>setTaskForm({...taskForm,title:e.target.value})} placeholder="Ex.: Criar página inicial"/></label><label>Descrição<textarea value={taskForm.description} onChange={e=>setTaskForm({...taskForm,description:e.target.value})} placeholder="Descreva o que precisa ser feito..."/></label><div className="form-row"><label>Setor<select value={taskForm.department} onChange={e=>setTaskForm({...taskForm,department:e.target.value})}>{departments.map(d=><option key={d}>{d}</option>)}</select></label><label>Responsável<select value={taskForm.assigned_to} onChange={e=>setTaskForm({...taskForm,assigned_to:e.target.value})}><option value="">Não definido</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label></div><div className="form-row"><label>Prioridade<select value={taskForm.priority} onChange={e=>setTaskForm({...taskForm,priority:e.target.value})}>{Object.entries(priorities).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label>Prazo de entrega<input type="date" value={taskForm.deadline} onChange={e=>setTaskForm({...taskForm,deadline:e.target.value})}/></label></div><label>Status<select value={taskForm.status} onChange={e=>setTaskForm({...taskForm,status:e.target.value})}>{columns.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label><button className="primary full" disabled={saving}>{saving?'Salvando...':'Salvar tarefa'}</button></form></Modal>}
    {showClientForm && <Modal title="Novo cliente" onClose={()=>setShowClientForm(false)}><form className="data-form" onSubmit={saveClient}><label>Nome do solicitante<input required value={clientForm.name} onChange={e=>setClientForm({...clientForm,name:e.target.value})}/></label><label>Empresa<input value={clientForm.company} onChange={e=>setClientForm({...clientForm,company:e.target.value})}/></label><div className="form-row"><label>E-mail<input type="email" value={clientForm.email} onChange={e=>setClientForm({...clientForm,email:e.target.value})}/></label><label>Telefone<input value={clientForm.phone} onChange={e=>setClientForm({...clientForm,phone:e.target.value})}/></label></div><label>O que o cliente solicitou?<textarea value={clientForm.request_description} onChange={e=>setClientForm({...clientForm,request_description:e.target.value})}/></label><button className="primary full" disabled={saving}>{saving?'Salvando...':'Salvar cliente'}</button></form></Modal>}
  </div>;
}

function Stat({icon,label,value}) { return <div className="stat-card"><div className="stat-icon">{icon}</div><div><p>{label}</p><strong>{value}</strong></div></div>; }
function TaskCard({task,onMove}) {
  const next = columns[(columns.findIndex(c=>c.id===task.status)+1)%columns.length];
  return <article className="task-card"><div className="task-card-top"><span className={'priority '+task.priority}>{priorities[task.priority] || 'Média'}</span><span className="task-department">{task.department || 'Geral'}</span></div><h4>{task.title}</h4>{task.description && <p className="task-description">{task.description}</p>}<div className="task-meta"><span><CalendarDays size={13}/>{dateLabel(task.deadline)}</span><span className="assignee"><span className="tiny-avatar">{task.profiles?.full_name?.slice(0,1) || '?'}</span>{task.profiles?.full_name || 'Sem responsável'}</span></div><button className="move-button" onClick={()=>onMove(task,next.id)}>Mover para {next.title} <ArrowRight size={13}/></button></article>;
}
function TaskList({tasks}) { return <div className="task-list">{tasks.map(t=><div className="task-list-row" key={t.id}><div><strong>{t.title}</strong><small>{t.department || 'Geral'} · {t.profiles?.full_name || 'Sem responsável'}</small></div><span className={'list-status '+t.status}>{columns.find(c=>c.id===t.status)?.title}</span></div>)}{tasks.length===0 && <p className="muted">Nenhuma atividade cadastrada.</p>}</div>; }
function Modal({title,children,onClose}) { return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><section className="modal"><div className="modal-heading"><h2>{title}</h2><button className="icon-button" onClick={onClose}><X size={18}/></button></div>{children}</section></div>; }


function ChatNotifications({ supabase, session, onOpenChat, onUnreadChange }) {
  const [unread, setUnread] = useState(0);
  const [latest, setLatest] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!session) return;
    const readKey = 'vexlor-team-chat-read-' + session.user.id;
    const lastRead = localStorage.getItem(readKey) || new Date().toISOString();
    supabase.from('chat_messages').select('id, user_id, created_at')
      .gt('created_at', lastRead).neq('user_id', session.user.id)
      .then(({ data, error }) => {
        if (!error && data) {
          setUnread(data.length);
          onUnreadChange?.(data.length);
        }
      });
    const subscription = supabase.channel('workspace-notifications-' + session.user.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, ({ new: item }) => {
        if (item.user_id === session.user.id) return;
        const title = (item.sender_name || 'Integrante') + ' • ' + (item.sender_department || item.channel || 'Vexlor');
        const body = item.content || 'Nova mensagem recebida';
        setLatest(current => [{ id: item.id, title, body, channel: item.channel }, ...current].slice(0, 10));
        setUnread(count => { const next = count + 1; onUnreadChange?.(next); return next; });
      }).subscribe();
    return () => { supabase.removeChannel(subscription); };
  }, [supabase, session.user.id, onUnreadChange]);

  return <div className="notification-control">
    <button className="icon-button notification-bell" title="Notificações do chat" onClick={() => { setOpen(value => !value); setUnread(0); onUnreadChange?.(0); }}>
      <Bell size={18}/>{unread > 0 && <span className="notification-count">{unread > 9 ? '9+' : unread}</span>}
    </button>
    {open && <div className="notification-preview">
      <strong>Notificações</strong>
      {latest.length === 0 && <small>Você não tem mensagens novas.</small>}
      {latest.map(item => <button key={item.id} onClick={() => { setOpen(false); localStorage.setItem('vexlor-team-chat-read-' + session.user.id, new Date().toISOString()); onOpenChat(); }}>
        <b>{item.title}</b><span>{item.body}</span>
      </button>)}
    </div>}
  </div>;
}


function LoginTransition() {
  const logo = `${import.meta.env.BASE_URL}vexlor-logo.svg?v=3`;
  return <div className="vexlor-entry-screen" aria-label="Entrando no Vexlor Workspace">
    <img className="entry-logo-full" src={logo} alt="Vexlor Labs" />
    <div className="entry-logo-halves" aria-hidden="true">
      <div className="entry-logo-half entry-logo-left"><img src={logo} alt="" /></div>
      <div className="entry-logo-half entry-logo-right"><img src={logo} alt="" /></div>
    </div>
  </div>;
}
