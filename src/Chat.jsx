import { useEffect, useState } from 'react';
import { Hash, Send, MessageCircle, Users, LoaderCircle } from 'lucide-react';

const channels = [
  { id: 'geral', name: 'Geral', description: 'Responsáveis: Todos os integrantes', icon: Users },
  { id: 'vexlor-ai', name: 'Vexlor.IA', description: 'Responsável: Lucas' },
  { id: 'vexlor-growth', name: 'Vexlor.Growth', description: 'Responsável: Huerick' },
  { id: 'vexlor-digital', name: 'Vexlor.Digital', description: 'Responsável: Luis Felipe' },
  { id: 'vexlor-analista', name: 'Vexlor.Analista', description: 'Responsável: Gustavo' },
];


function groupResponsibleName(item) {
  const department = String(item.sender_department || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const responsibleByDepartment = {
    'vexloranalista': 'Gustavo',
    'analista': 'Gustavo',
    'vexlorgrowth': 'Huerick',
    'growth': 'Huerick',
    'vexlorai': 'Lucas',
    'ia': 'Lucas',
    'vexlordigital': 'Luis Felipe',
    'digital': 'Luis Felipe',
  };
  return responsibleByDepartment[department] || item.sender_name || 'Integrante';
}

export default function Chat({ supabase, session }) {
  const [active, setActive] = useState('geral');
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [senderName, setSenderName] = useState(session.user.user_metadata?.full_name || session.user.user_metadata?.name || 'Integrante');
  const [senderDepartment, setSenderDepartment] = useState('');
  const [profileById, setProfileById] = useState({});
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [unread, setUnread] = useState({});
  const ownDepartmentChannel = { 'Vexlor.IA': 'vexlor-ai', 'Vexlor.Growth': 'vexlor-growth', 'Vexlor.Digital': 'vexlor-digital', 'Vexlor.Analista': 'vexlor-analista' }; 
  const visibleChannels = channels;
  const selected = channels.find(item => item.id === active);
  const canAccess = true;

  // Guarda a última leitura por setor neste navegador e por integrante.
  useEffect(() => {
    const key = 'vexlor-chat-read-' + session.user.id;
    const stored = JSON.parse(localStorage.getItem(key) || '{}');
    const now = new Date().toISOString();
    const initial = { ...stored };
    let changed = false;

    channels.forEach(channel => {
      if (!initial[channel.id]) {
        initial[channel.id] = now;
        changed = true;
      }
    });
    if (changed) localStorage.setItem(key, JSON.stringify(initial));

    let alive = true;
    supabase.from('chat_messages')
      .select('id, channel, user_id, created_at')
      .in('channel', channels.map(channel => channel.id))
      .order('created_at', { ascending: false })
      .limit(500)
      .then(({ data, error: queryError }) => {
        if (!alive || queryError || !data) return;
        const counts = {};
        data.forEach(item => {
          if (item.user_id !== session.user.id &&
              item.created_at > (initial[item.channel] || now)) {
            counts[item.channel] = (counts[item.channel] || 0) + 1;
          }
        });
        setUnread(counts);
      });

    const subscriptions = channels.map(channel => supabase.channel('chat-notify-' + channel.id)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'chat_messages',
        filter: 'channel=eq.' + channel.id
      }, ({ new: incoming }) => {
        if (!alive || incoming.user_id === session.user.id) return;
        if (channel.id === active) {
          const next = { ...JSON.parse(localStorage.getItem(key) || '{}'), [channel.id]: incoming.created_at };
          localStorage.setItem(key, JSON.stringify(next));
          return;
        }
        setUnread(current => ({ ...current, [channel.id]: (current[channel.id] || 0) + 1 }));
      }).subscribe());

    return () => {
      alive = false;
      subscriptions.forEach(subscription => supabase.removeChannel(subscription));
    };
  }, [supabase, session.user.id, active]);

  function openChannel(channelId) {
    setActive(channelId);
    setUnread(current => ({ ...current, [channelId]: 0 }));
    const key = 'vexlor-chat-read-' + session.user.id;
    const stored = JSON.parse(localStorage.getItem(key) || '{}');
    stored[channelId] = new Date().toISOString();
    localStorage.setItem(key, JSON.stringify(stored));
  }

  useEffect(() => {
    let alive = true;
    setMessages([]);
    setLoading(canAccess);
    setError('');

    supabase.from('profiles').select('id, full_name, department')
      .then(({ data }) => {
        if (!alive || !data) return;
        const profiles = Object.fromEntries(data.map(profile => [profile.id, profile]));
        setProfileById(profiles);
        const ownProfile = profiles[session.user.id];
        if (ownProfile?.full_name && !['novo integrante', 'integrante'].includes(String(ownProfile.full_name).trim().toLowerCase())) setSenderName(ownProfile.full_name);
        else setError('Seu perfil não tem um nome válido cadastrado. Peça ao administrador para corrigir seu cadastro.');
        if (ownProfile?.department) {
          setSenderDepartment(ownProfile.department);
          const ownChannel = ownDepartmentChannel[ownProfile.department];
          if (ownChannel) setActive(current => current === 'geral' ? ownChannel : current);
        } else setError('Seu perfil não tem um setor cadastrado. Peça ao administrador para corrigir seu cadastro.');
      });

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
    if (!content || sending) return;
    setSending(true);
    setError('');
    if (!senderDepartment || !senderName || senderName === 'Integrante') {
      setError('Não foi possível identificar seu nome e setor. Confira seu cadastro antes de enviar mensagens.');
      setSending(false);
      return;
    }
    const { data, error: insertError } = await supabase.from('chat_messages')
      .insert({ channel: active, content, user_id: session.user.id, sender_name: senderName, sender_department: senderDepartment })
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
        return <button key={item.id} className={'chat-room ' + (active === item.id ? 'active' : '')} onClick={() => openChannel(item.id)}>
          <span className="chat-room-icon"><Icon size={17}/></span>
          <span className="chat-room-label"><strong>{item.name}</strong><small>{item.description}</small></span>
          {(unread[item.id] || 0) > 0 && <span className="chat-unread-badge" aria-label={unread[item.id] + ' mensagens não lidas'}>{unread[item.id] > 99 ? '99+' : unread[item.id]}</span>}
        </button>;
      })}
    </aside>
    <div className="chat-conversation">
      <header className="chat-header"><div className="chat-header-icon"><Hash size={18}/></div><div><h2>{selected.name}</h2><p>{selected.description}</p></div></header>
      <>
          <div className="chat-messages">
            {loading && <div className="chat-empty"><LoaderCircle className="spin"/> Carregando mensagens...</div>}
            {!loading && messages.length === 0 && <div className="chat-empty"><MessageCircle size={28}/><strong>Esta conversa está começando</strong><span>Envie a primeira mensagem para a equipe.</span></div>}
            {messages.map(item => {
              const own = item.user_id === session.user.id;
              const profile = profileById[item.user_id] || {};
              const messageIdentity = { ...item, sender_name: profile.full_name || item.sender_name, sender_department: profile.department || item.sender_department };
              const savedName = String(messageIdentity.sender_name || '').trim();
              const validSavedName = savedName && !['novo integrante', 'integrante', 'null', 'undefined'].includes(savedName.toLowerCase());
              const displayedSender = active === 'geral' ? (own ? (validSavedName ? savedName : senderName) : groupResponsibleName(messageIdentity)) : (own ? 'Você' : (validSavedName ? savedName : 'Integrante'));
              return <article key={item.id} className={'chat-message ' + (own ? 'own' : '')}>
                <div className="chat-message-avatar">{(active === 'geral' ? displayedSender : (item.sender_name || item.user_id || '?')).slice(0,1).toUpperCase()}</div>
                <div className="chat-message-body"><div className="chat-message-meta"><strong>{displayedSender}</strong><small className="chat-message-department">{messageIdentity.sender_department || selected.name}</small><time>{new Date(item.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time></div><p>{item.content}</p></div>
              </article>;
            })}
          </div>
          <form className="chat-composer" onSubmit={sendMessage}>
            <input value={message} onChange={event => setMessage(event.target.value)} placeholder={'Mensagem para ' + selected.name + '...'} maxLength={4000}/>
            <button className="primary" disabled={sending || !message.trim()} aria-label="Enviar mensagem">{sending ? <LoaderCircle size={17} className="spin"/> : <Send size={17}/>}<span>Enviar</span></button>
          </form>
      </>
      {error && <div className="chat-error">{error}</div>}
    </div>
  </section>;
}
