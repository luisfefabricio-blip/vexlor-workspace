import { useEffect, useMemo, useState } from 'react';
import { Plus, TrendingUp, TrendingDown, Wallet, Target, LoaderCircle } from 'lucide-react';

const money = value => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value || 0));
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const categories = { income: ['Venda de serviços', 'Venda de produtos', 'Contratos', 'Comissões', 'Outros recebimentos'], expense: ['Marketing e publicidade', 'Salários e pagamentos', 'Ferramentas e plataformas', 'Equipamentos', 'Impostos', 'Internet e infraestrutura', 'Outros gastos'] };

export default function Finance({ supabase, session }) {
  const [transactions, setTransactions] = useState([]);
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showTransaction, setShowTransaction] = useState(false);
  const [showGoal, setShowGoal] = useState(false);
  const [filter, setFilter] = useState('month');
  const [form, setForm] = useState({ type: 'income', description: '', amount: '', category: 'Venda de serviços', occurred_on: today() });
  const [goal, setGoal] = useState({ name: '', period_type: 'monthly', target_value: '', starts_on: today(), ends_on: today() });
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true); setError('');
    const [t, g, p] = await Promise.all([
      supabase.from('financial_transactions').select('*').order('occurred_on', { ascending: false }).limit(500),
      supabase.from('financial_goals').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, full_name')
    ]);
    if (t.error || g.error || p.error) setError((t.error || g.error || p.error).message);
    const names = Object.fromEntries((p.data || []).map(person => [person.id, person.full_name]));
    setTransactions((t.data || []).map(item => ({ ...item, profiles: { full_name: names[item.created_by] } }))); setGoals(g.data || []); setLoading(false);
  }
  useEffect(() => { load(); }, [supabase]);

  const visible = useMemo(() => {
    const now = new Date(today() + 'T12:00:00');
    const start = new Date(now);
    if (filter === 'day') start.setDate(start.getDate());
    if (filter === 'week') start.setDate(start.getDate() - 6);
    if (filter === 'month') start.setDate(1);
    if (filter === 'year') start.setMonth(0, 1);
    const from = start.toLocaleDateString('en-CA');
    return transactions.filter(item => item.occurred_on >= from && item.occurred_on <= today());
  }, [transactions, filter]);

  const income = visible.filter(x => x.type === 'income').reduce((s, x) => s + Number(x.amount), 0);
  const expense = visible.filter(x => x.type === 'expense').reduce((s, x) => s + Number(x.amount), 0);
  const profit = income - expense;

  async function saveTransaction(e) {
    e.preventDefault(); setSaving(true); setError('');
    const { error } = await supabase.from('financial_transactions').insert({ ...form, amount: Number(form.amount), created_by: session.user.id });
    if (error) setError(error.message);
    else { setShowTransaction(false); setForm({ type: 'income', description: '', amount: '', category: 'Venda de serviços', occurred_on: today() }); await load(); }
    setSaving(false);
  }
  async function saveGoal(e) {
    e.preventDefault(); setSaving(true); setError('');
    const { error } = await supabase.from('financial_goals').insert({ ...goal, target_value: Number(goal.target_value), created_by: session.user.id });
    if (error) setError(error.message);
    else { setShowGoal(false); setGoal({ name: '', period_type: 'monthly', target_value: '', starts_on: today(), ends_on: today() }); await load(); }
    setSaving(false);
  }

  return <div className="feature-page">
    <div className="feature-toolbar"><p className="muted">Acompanhe receitas, despesas, lucro e metas da empresa.</p><button className="primary" onClick={() => setShowTransaction(true)}><Plus size={16}/> Nova movimentação</button></div>
    {error && <div className="alert error">{error}</div>}
    <div className="finance-filter"><span>Período</span><select value={filter} onChange={e => setFilter(e.target.value)}><option value="day">Hoje</option><option value="week">Últimos 7 dias</option><option value="month">Este mês</option><option value="year">Este ano</option></select></div>
    <div className="stats-grid finance-stats">
      <div className="stat-card"><div className="stat-icon"><TrendingUp/></div><div><p>Receitas</p><strong>{money(income)}</strong></div></div>
      <div className="stat-card"><div className="stat-icon"><TrendingDown/></div><div><p>Despesas</p><strong>{money(expense)}</strong></div></div>
      <div className="stat-card"><div className="stat-icon"><Wallet/></div><div><p>Lucro</p><strong>{money(profit)}</strong></div></div>
    </div>
    <section className="panel"><div className="panel-heading"><div><h3>Resultado financeiro</h3><p className="muted">Comparação entre receitas e despesas no período.</p></div></div>
      <div className="finance-bars"><div><span>Receitas</span><div className="bar-track"><i className="bar-income" style={{ width: income + expense ? (income / Math.max(income, expense) * 100) + '%' : '0%' }}/></div><b>{money(income)}</b></div><div><span>Despesas</span><div className="bar-track"><i className="bar-expense" style={{ width: income + expense ? (expense / Math.max(income, expense) * 100) + '%' : '0%' }}/></div><b>{money(expense)}</b></div></div>
    </section>
    <section className="panel"><div className="panel-heading"><div><h3>Metas financeiras</h3><p className="muted">Defina período, datas e valor manualmente.</p></div><button className="primary" onClick={() => setShowGoal(true)}><Plus size={16}/> Nova meta</button></div>
      <div className="goal-list">{goals.map(item => {
        const total = transactions.filter(t => t.type === 'income' && t.occurred_on >= item.starts_on && t.occurred_on <= item.ends_on).reduce((s,t) => s + Number(t.amount), 0);
        const pct = Math.min(100, total / Number(item.target_value) * 100);
        return <div className="goal-row" key={item.id}><div className="goal-head"><div><strong><Target size={15}/> {item.name}</strong><small>{new Date(item.starts_on + 'T12:00:00').toLocaleDateString('pt-BR')} até {new Date(item.ends_on + 'T12:00:00').toLocaleDateString('pt-BR')} · {{daily:'Diária',weekly:'Semanal',monthly:'Mensal',yearly:'Anual'}[item.period_type]}</small></div><b>{pct.toFixed(0)}%</b></div><div className="bar-track"><i className="bar-income" style={{width:pct+'%'}}/></div><small>{money(total)} de {money(item.target_value)}</small></div>;
      })}{goals.length === 0 && <p className="muted">Nenhuma meta cadastrada ainda.</p>}</div>
    </section>
    <section className="panel"><div className="panel-heading"><div><h3>Movimentações recentes</h3><p className="muted">Cada lançamento identifica quem cadastrou.</p></div></div>
      {loading ? <p className="muted"><LoaderCircle className="spin" size={15}/> Carregando...</p> : <div className="finance-table">{visible.map(item => <div className="finance-row" key={item.id}><div><strong>{item.description}</strong><small>{item.category} · {new Date(item.occurred_on + 'T12:00:00').toLocaleDateString('pt-BR')} · {item.profiles?.full_name || 'Integrante'}</small></div><b className={item.type === 'income' ? 'positive' : 'negative'}>{item.type === 'income' ? '+' : '−'} {money(item.amount)}</b></div>)}{visible.length === 0 && <p className="muted">Nenhuma movimentação neste período.</p>}</div>}
    </section>
    {showTransaction && <div className="modal-backdrop"><section className="modal"><div className="modal-heading"><h2>Nova movimentação</h2><button className="icon-button" onClick={() => setShowTransaction(false)}>×</button></div><form className="data-form" onSubmit={saveTransaction}><label>Tipo<select value={form.type} onChange={e=>setForm({...form,type:e.target.value,category:categories[e.target.value][0]})}><option value="income">Receita</option><option value="expense">Despesa</option></select></label><label>Descrição<input required maxLength="240" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label><div className="form-row"><label>Valor (R$)<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})}/></label><label>Categoria<select required value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{categories[form.type].map(category => <option key={category} value={category}>{category}</option>)}</select></label></div><label>Data<input required type="date" value={form.occurred_on} onChange={e=>setForm({...form,occurred_on:e.target.value})}/></label><button className="primary full" disabled={saving}>{saving?'Salvando...':'Salvar movimentação'}</button></form></section></div>}
    {showGoal && <div className="modal-backdrop"><section className="modal"><div className="modal-heading"><h2>Nova meta financeira</h2><button className="icon-button" onClick={() => setShowGoal(false)}>×</button></div><form className="data-form" onSubmit={saveGoal}><label>Nome da meta<input required maxLength="120" value={goal.name} onChange={e=>setGoal({...goal,name:e.target.value})} placeholder="Ex.: Faturamento da empresa"/></label><div className="form-row"><label>Período<select value={goal.period_type} onChange={e=>setGoal({...goal,period_type:e.target.value})}><option value="daily">Diária</option><option value="weekly">Semanal</option><option value="monthly">Mensal</option><option value="yearly">Anual</option></select></label><label>Valor desejado (R$)<input required type="number" min="0.01" step="0.01" value={goal.target_value} onChange={e=>setGoal({...goal,target_value:e.target.value})}/></label></div><div className="form-row"><label>Data de início<input required type="date" value={goal.starts_on} onChange={e=>setGoal({...goal,starts_on:e.target.value})}/></label><label>Data de término<input required type="date" min={goal.starts_on} value={goal.ends_on} onChange={e=>setGoal({...goal,ends_on:e.target.value})}/></label></div><button className="primary full" disabled={saving}>{saving?'Salvando...':'Criar meta'}</button></form></section></div>}
  </div>;
}
