import { useEffect, useState } from 'react';
import { Hash, Send, MessageCircle, Users, LoaderCircle, LockKeyhole } from 'lucide-react';

const channels = [
  { id: 'geral', name: 'Geral', description: 'Todos os integrantes', icon: Users },
  { id: 'vexlor-ai', name: 'Vexlor.IA', description: 'Responsável: Lucas • Acesso: Lucas e Luis Felipe', allowedEmails: ['lucasgarniersantos@gmail.com', 'luis.fefabricio@gmail.com'] },
  { id: 'vexlor-growth', name: 'Vexlor.Growth', description: 'Responsável: Ninguém (ainda)' },
  { id: 'vexlor-digital', name: 'Vexlor.Digital', description: 'Responsável: Luis Felipe', responsibleEmail: 'luis.fefabricio@gmail.com' },
  { id: 'vexlor-analista', name: 'Vexlor.Analista', description: 'Responsável ainda não definido' },
];

export default function Chat({ supabase, session }) {
  const [active, setActive] = useState('geral');
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [senderName, setSenderName] = useState(session.user.email || 'Integrante');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const currentEmail = (session.user.email || '').toLowerCase();
  const visibleChannels = channels;
  const selected = channels.find(item => item.id === active);
  const canAccess = !selected.allowedEmails || selected.allowedEmails.includes(currentEmail);

  useEffect(() => {
    let alive = true;
    setMessages([]);
    setLoading(canAccess);
    setError('');

    supabase.from('profiles').select('full_name').eq('id', session.user.id).maybeSingle()
      .then(({ data }) => {
        if (alive && data?.full_name) setSenderName(data.full_name);
      });

    if (!canAccess) {
      return () => { alive = false; };
    }

    supabase.from('chat_messages').select('*').eq('channel', active)
      .order('created_at', { ascending: true }).limit(200)
      .then(({ data, error: queryError }) => {
        if (!alive) return;
        if (queryError) setError(queryError.message);
        setMessages(data || []);
        setLoading(false);
      });

    const subscription = supabase.channel('chat-' + active)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'chat_messages',
        filter: 'channel=eq.' + active
      }, ({ new: incoming }) => {
        if (alive) setMessages(current => current.some(item => item.id === incoming.id) ? current : [...current, incoming]);
      }).subscribe();

    return () => {
      alive = false;
      supabase.removeChannel(subscription);
    };
  }, [supabase, session.user.id, active, canAccess]);

  async function sendMessage(event) {
    event.preventDefault();
    const content = message.trim();
    if (!content || sending || !canAccess) return;
    setSending(true);
    setError('');
    const { data, error: insertError } = await supabase.from('chat_messages')
      .insert({ channel: active, content, user_id: session.user.id, sender_name: senderName })
      .select().single();
    if (insertError) setError(insertError.message);
    else {
      setMessages(current => current.some(item => item.id === data.id) ? current : [...current, data]);
      setMessage('');
    }
    setSending(false);
  }

  return <section className="chat-page">
    <aside className="chat-rooms">
      <div className="chat-rooms-heading"><MessageCircle size={18}/><div><strong>Conversas</strong><small>Equipe Vexlor</small></div></div>
      {visibleChannels.map(item => {
        const Icon = item.icon || Hash;
        return <button key={item.id} className={'chat-room ' + (active === item.id ? 'active' : '')} onClick={() => setActive(item.id)}>
          <span className="chat-room-icon"><Icon size={17}/></span>
          <span className="chat-room-label"><strong>{item.name}</strong><small>{item.description}</small></span>
        </button>;
      })}
    </aside>
    <div className="chat-conversation">
      <header className="chat-header"><div className="chat-header-icon"><Hash size={18}/></div><div><h2>{selected.name}</h2><p>{selected.description}</p></div></header>
      {!canAccess ? (
        <div className="chat-messages">
          <div className="chat-empty"><LockKeyhole size={28}/><strong>Conversa restrita ao responsável</strong><span>Somente {selected.description.replace('Responsável: ', '')} pode visualizar e enviar mensagens neste setor.</span></div>
        </div>
      ) : (
        <>
          <div className="chat-messages">
            {loading && <div className="chat-empty"><LoaderCircle className="spin"/> Carregando mensagens...</div>}
            {!loading && messages.length === 0 && <div className="chat-empty"><MessageCircle size={28}/><strong>Esta conversa está começando</strong><span>Envie a primeira mensagem para a equipe.</span></div>}
            {messages.map(item => {
              const own = item.user_id === session.user.id;
              return <article key={item.id} className={'chat-message ' + (own ? 'own' : '')}>
                <div className="chat-message-avatar">{(item.sender_name || item.user_id || '?').slice(0,1).toUpperCase()}</div>
                <div className="chat-message-body"><div className="chat-message-meta"><strong>{own ? 'Você' : (item.sender_name || 'Integrante')}</strong><time>{new Date(item.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time></div><p>{item.content}</p></div>
              </article>;
            })}
          </div>
          <form className="chat-composer" onSubmit={sendMessage}>
            <input value={message} onChange={event => setMessage(event.target.value)} placeholder={'Mensagem para ' + selected.name + '...'} maxLength={4000}/>
            <button className="primary" disabled={sending || !message.trim()} aria-label="Enviar mensagem">{sending ? <LoaderCircle size={17} className="spin"/> : <Send size={17}/>}<span>Enviar</span></button>
          </form>
        </>
      )}
      {error && <div className="chat-error">{error}</div>}
    </div>
  </section>;
}
