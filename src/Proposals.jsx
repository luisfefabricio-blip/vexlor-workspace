import { useEffect, useMemo, useState } from 'react';
import { Plus, CalendarDays, Clock3, CheckCircle2, XCircle, Users, LoaderCircle } from 'lucide-react';

const departments = ['Vexlor.IA', 'Vexlor.Growth', 'Vexlor.Digital', 'Vexlor.Analista'];
const teamMembers = [
  { key: 'gustavo', name: 'Gustavo', department: 'Vexlor.Analista' },
  { key: 'huerick', name: 'Huerick', department: 'Vexlor.Growth' },
  { key: 'lucas', name: 'Lucas', department: 'Vexlor.IA' },
  { key: 'luis', name: 'Luis', department: 'Vexlor.Digital' }
];
const priorities = { low: 'Baixa', medium: 'Média', high: 'Alta', urgent: 'Urgente' };
const blank = { title: '', objective: '', description: '', department: 'Vexlor.IA', topics: '', meeting_notes: '', meeting_date: '', meeting_minutes: '60', deadline: '', priority: 'medium' };

export default function Proposals({ supabase, session, profiles, onTaskCreated }) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(blank);
  const [people, setPeople] = useState({});
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  async function load() {
    setLoading(true);
    const { data, error } = await supabase.from('project_proposals').select('*').order('created_at', { ascending: false });
    if (error) setError(error.message); else setItems(data || []);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  const visible = useMemo(() => filter === 'all' ? items : items.filter(p => p.status === filter), [items, filter]);
  const updatePerson = (id, patch) => setPeople(current => ({ ...current, [id]: { available: false, when: '', ...(current[id] || {}), ...patch } }));
  const participantData = () => teamMembers.map(person => {
    const profile = profiles.find(p => (p.full_name || '').trim().toLowerCase() === person.name.toLowerCase() || (person.key === 'luis' && (p.full_name || '').trim().toLowerCase() === 'luis felipe'));
    return { id: profile?.id || null, name: person.name, department: person.department, available: !!people[person.key]?.available, when: people[person.key]?.when || '', accountPending: !profile };
  });

  async function saveProposal(event) {
    event.preventDefault(); setSaving(true); setError('');
    const payload = { ...form, meeting_minutes: Number(form.meeting_minutes) || 0, participants: participantData(), status: 'pending', created_by: session.user.id };
    const { error } = await supabase.from('project_proposals').insert(payload);
    if (error) setError(error.message);
    else { setForm(blank); setPeople({}); setShowForm(false); await load(); }
    setSaving(false);
  }

  async function decide(proposal, status) {
    setSaving(true); setError('');
    if (status === 'approved') {
      const participants = proposal.participants || [];
      const peopleText = participants.length ? participants.map(p => `- ${p.name}: ${p.available ? 'Participa' : 'Não participa'}${p.when ? ' | Disponibilidade: ' + p.when : ''}`).join('\n') : 'Não foram definidos participantes.';
      const description = [
        proposal.description && 'Descrição: ' + proposal.description,
        proposal.objective && 'Objetivo: ' + proposal.objective,
        proposal.topics && 'Tópicos discutidos:\n' + proposal.topics,
        proposal.meeting_notes && 'Observações da reunião:\n' + proposal.meeting_notes,
        'Reunião: ' + (proposal.meeting_date || 'Não informada') + ' | Tempo gasto: ' + (proposal.meeting_minutes || 0) + ' minutos',
        'Integrantes:\n' + peopleText,
        'Proposta aprovada e convertida em tarefa.'
      ].filter(Boolean).join('\n\n');
      const { data: task, error: taskError } = await supabase.from('tasks').insert({
        title: proposal.title, description, department: proposal.department || 'Vexlor.IA',
        status: 'todo', priority: proposal.priority || 'medium', deadline: proposal.deadline || null,
        created_by: session.user.id, assigned_to: null
      }).select('id').single();
      if (taskError) { setError('Não foi possível criar a tarefa: ' + taskError.message); setSaving(false); return; }
      const { error: updateError } = await supabase.from('project_proposals').update({ status, task_id: task.id, decided_at: new Date().toISOString() }).eq('id', proposal.id);
      if (updateError) setError('A tarefa foi criada, mas não foi possível atualizar a proposta: ' + updateError.message);
      else await onTaskCreated?.();
    } else {
      const { error } = await supabase.from('project_proposals').update({ status, decided_at: new Date().toISOString() }).eq('id', proposal.id);
      if (error) setError(error.message);
    }
    await load(); setSaving(false);
  }

  return <section className="feature-page">
    <div className="feature-toolbar">
      <div><p className="muted">Registre ideias, reuniões e decisões antes de transformar propostas em tarefas.</p></div>
      <button className="primary" onClick={() => setShowForm(true)}><Plus size={17}/> Nova proposta</button>
    </div>
    <div className="proposal-filters">
      {[['all','Todas'],['pending','Em análise'],['approved','Aprovadas'],['rejected','Reprovadas']].map(([value,label]) => <button key={value} className={filter===value?'active':''} onClick={() => setFilter(value)}>{label}</button>)}
    </div>
    {error && <div className="alert error">{error}</div>}
    {loading ? <div className="loading-line"><LoaderCircle className="spin" size={16}/> Carregando propostas...</div> :
      <div className="proposal-grid">{visible.map(p => <article className="proposal-card" key={p.id}>
        <div className="proposal-card-head"><span className={'proposal-status '+p.status}>{p.status==='pending'?'Em análise':p.status==='approved'?'Aprovada':'Reprovada'}</span><span className="task-department">{p.department}</span></div>
        <h3>{p.title}</h3>
        {p.objective && <p className="muted">{p.objective}</p>}
        {p.description && <p>{p.description}</p>}
        <div className="proposal-meta"><span><CalendarDays size={14}/>{p.meeting_date ? new Date(p.meeting_date+'T12:00:00').toLocaleDateString('pt-BR') : 'Reunião não definida'}</span><span><Clock3 size={14}/>{p.meeting_minutes || 0} min</span><span><Users size={14}/>{(p.participants || []).filter(x=>x.available).length} participantes</span></div>
        {p.topics && <details><summary>Tópicos discutidos</summary><p>{p.topics}</p></details>}
        {p.meeting_notes && <details><summary>Observações da reunião</summary><p>{p.meeting_notes}</p></details>}
        {(p.participants || []).length > 0 && <details><summary>Integrantes e disponibilidade</summary><ul>{p.participants.map(person=><li key={person.id}>{person.name}: {person.available?'Pode participar':'Não pode participar'}{person.when?' — '+person.when:''}</li>)}</ul></details>}
        {p.status==='pending' && <div className="proposal-actions"><button className="primary" disabled={saving} onClick={()=>decide(p,'approved')}><CheckCircle2 size={15}/> Aprovar e enviar ao quadro</button><button className="secondary" disabled={saving} onClick={()=>decide(p,'rejected')}><XCircle size={15}/> Reprovar</button></div>}
        {p.status==='approved' && <p className="proposal-result"><CheckCircle2 size={15}/> Convertida em tarefa no quadro padrão.</p>}
      </article>)}{visible.length===0 && <div className="empty-state">Nenhuma proposta nesta categoria.</div>}</div>}
    {showForm && <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowForm(false);}}><section className="modal proposal-modal"><div className="modal-heading"><h2>Nova proposta</h2><button className="icon-button" onClick={()=>setShowForm(false)}>×</button></div>
      <form className="data-form" onSubmit={saveProposal}>
        <label>Nome da proposta<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="Ex.: Campanha de divulgação"/></label>
        <label>Objetivo<textarea value={form.objective} onChange={e=>setForm({...form,objective:e.target.value})} placeholder="O que queremos alcançar?"/></label>
        <label>Descrição<textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Explique a ideia..."/></label>
        <div className="form-row"><label>Setor responsável<select value={form.department} onChange={e=>setForm({...form,department:e.target.value})}>{departments.map(d=><option key={d}>{d}</option>)}</select></label><label>Prioridade<select value={form.priority} onChange={e=>setForm({...form,priority:e.target.value})}>{Object.entries(priorities).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div>
        <label>Tópicos discutidos<textarea value={form.topics} onChange={e=>setForm({...form,topics:e.target.value})} placeholder="Um tópico por linha..."/></label>
        <label>Observações e decisões da reunião<textarea value={form.meeting_notes} onChange={e=>setForm({...form,meeting_notes:e.target.value})}/></label>
        <div className="form-row"><label>Data da reunião<input type="date" value={form.meeting_date} onChange={e=>setForm({...form,meeting_date:e.target.value})}/></label><label>Tempo gasto (minutos)<input type="number" min="0" value={form.meeting_minutes} onChange={e=>setForm({...form,meeting_minutes:e.target.value})}/></label></div>
        <label>Prazo previsto para conclusão<input type="date" value={form.deadline} onChange={e=>setForm({...form,deadline:e.target.value})}/></label>
        <div className="proposal-people"><strong>Integrantes e disponibilidade</strong><p className="muted">Marque quem pode participar e informe quando cada pessoa estará disponível.</p>
          {teamMembers.map(person=><div className="proposal-person" key={person.key}><label className="proposal-check"><input type="checkbox" checked={!!people[person.key]?.available} onChange={e=>updatePerson(person.key,{available:e.target.checked})}/><span>{person.name} <small>({person.department})</small></span></label><select aria-label={'Disponibilidade de '+person.name} value={people[person.key]?.when || ''} onChange={e=>updatePerson(person.key,{when:e.target.value})}><option value="">Quando (opcional)</option><option value="Imediatamente">Imediatamente</option><option value="Esta semana">Esta semana</option><option value="Próxima semana">Próxima semana</option><option value="A combinar">A combinar</option><option value="Indisponível">Indisponível</option></select></div>)}
        </div>
        <button className="primary full" disabled={saving}>{saving?'Salvando...':'Salvar proposta em análise'}</button>
      </form>
    </section></div>}
  </section>;
}
