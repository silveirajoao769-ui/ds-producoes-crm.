"use client";

import { useState } from "react";

const menu = [
  { section: "VISÃO GERAL", items: [{ label: "Dashboard", icon: "▦" }] },
  { section: "COMERCIAL", items: [
    { label: "Empresas", icon: "▤" },
    { label: "Contatos", icon: "♙" },
    { label: "Oportunidades", icon: "◎" },
    { label: "Propostas", icon: "▧" },
    { label: "Contratos", icon: "▣" }
  ]},
  { section: "GESTÃO", items: [
    { label: "Tarefas", icon: "✓" },
    { label: "Atividades", icon: "↗" },
    { label: "Relatórios", icon: "▥" }
  ]}
];

export default function Home() {
  const [active, setActive] = useState("Dashboard");
  const [mobileMenu, setMobileMenu] = useState(false);

  return (
    <main className="shell">
      <aside className={mobileMenu ? "sidebar sidebarOpen" : "sidebar"}>
        <div className="brand">
          <div className="brandLogo"><img src="/ds-producoes.svg" alt="DS Produções" /></div>
          <div><strong>DS PRODUÇÕES</strong><span>27.062.031/0001-23</span></div>
        </div>
        <div className="workspace"><span className="workspaceDot" /> Espaço de trabalho <b>⌄</b></div>
        <nav>
          {menu.map(group => <div className="navGroup" key={group.section}>
            <p>{group.section}</p>
            {group.items.map(item => <button key={item.label} onClick={() => { setActive(item.label); setMobileMenu(false); }} className={active === item.label ? "navItem active" : "navItem"}>
              <span className="navIcon">{item.icon}</span>{item.label}
            </button>)}
          </div>)}
        </nav>
        <div className="sidebarBottom"><div className="avatar"><img src="/ds-producoes.svg" alt="" /></div><div><strong>DS Produções</strong><span>CNPJ 27.062.031/0001-23</span></div><button aria-label="Configurações">⚙</button></div>
      </aside>

      <section className="mainArea">
        <header className="topbar">
          <button className="mobileToggle" onClick={() => setMobileMenu(!mobileMenu)}>☰</button>
          <div className="breadcrumb">Workspace <span>/</span> <strong>{active}</strong></div>
          <div className="topActions"><span className="status"><i /> Sistema online</span><button className="iconButton" aria-label="Notificações">♧</button><div className="userAvatar"><img src="/ds-producoes.svg" alt="DS Produções" /></div></div>
        </header>
        <div className="content">
          <div className="pageHeading">
            <div><div className="eyebrow">PAINEL DE CONTROLE</div><h1>{active === "Dashboard" ? "Visão geral" : active}</h1><p>Acompanhe e gerencie a operação comercial da DS Produções.</p></div>
            <button className="primaryButton" onClick={() => setActive("Empresas")}>＋ Novo cadastro</button>
          </div>

          <div className="welcomePanel">
            <div><span className="welcomeTag">DS PRODUÇÕES</span><h2>Seu comercial, em um só lugar.</h2><p>Organize relacionamentos, acompanhe oportunidades e transforme negociações em resultados.</p></div>
            <div className="welcomeGraphic"><div className="graphicLogo"><img src="/ds-producoes.svg" alt="DS Produções" /></div><span className="orbit orbitOne" /><span className="orbit orbitTwo" /></div>
          </div>

          <div className="sectionTitle"><div><h2>Indicadores comerciais</h2><p>Resumo da operação</p></div><span className="period">Este mês　⌄</span></div>
          <div className="statsGrid">
            <article className="statCard"><div className="statTop"><span>Empresas cadastradas</span><b className="statIcon violet">▤</b></div><strong>—</strong><small>Base de clientes</small></article>
            <article className="statCard"><div className="statTop"><span>Oportunidades abertas</span><b className="statIcon blue">◎</b></div><strong>—</strong><small>Em negociação</small></article>
            <article className="statCard"><div className="statTop"><span>Propostas enviadas</span><b className="statIcon orange">▧</b></div><strong>—</strong><small>Aguardando retorno</small></article>
            <article className="statCard"><div className="statTop"><span>Contratos ativos</span><b className="statIcon green">▣</b></div><strong>—</strong><small>Relacionamentos ativos</small></article>
          </div>

          <div className="dashboardGrid">
            <article className="panel pipeline"><div className="panelHeader"><div><h3>Funil de oportunidades</h3><p>Acompanhe cada etapa comercial</p></div><button onClick={() => setActive("Oportunidades")}>Ver oportunidades ↗</button></div>
              <div className="emptyState"><div className="emptyIcon">◎</div><strong>Seu funil começa aqui</strong><span>Cadastre uma oportunidade para acompanhar suas negociações.</span><button onClick={() => setActive("Oportunidades")}>Criar oportunidade</button></div>
            </article>
            <article className="panel quick"><div className="panelHeader"><div><h3>Acesso rápido</h3><p>Atalhos para sua rotina</p></div></div>
              <div className="quickGrid">{[{icon:"＋",name:"Nova empresa",to:"Empresas"},{icon:"♙",name:"Novo contato",to:"Contatos"},{icon:"◎",name:"Oportunidade",to:"Oportunidades"},{icon:"▧",name:"Criar proposta",to:"Propostas"}].map(x=><button key={x.name} onClick={()=>setActive(x.to)}><b>{x.icon}</b><span>{x.name}</span><i>↗</i></button>)}</div>
            </article>
          </div>
          <div className="footerNote"><span>DS PRODUÇÕES CRM</span><span>CNPJ: 27.062.031/0001-23 · Plataforma de gestão comercial</span></div>
        </div>
      </section>
    </main>
  );
}