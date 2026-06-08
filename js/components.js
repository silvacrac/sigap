import { logoutUser } from './auth.js';

export const components = {
    init: (pageId, userName = "Carregando...", userRole = "candidate", docType = "SIGAP Enterprise") => {
        const app = document.body;
        const isAdmin = userRole === 'admin';

        // --- FUNÇÃO AUXILIAR: GERA OS LINKS DE ACORDO COM O CARGO ---
        const getNavLinks = (isMobile = false) => {
            const activeClass = isMobile ? 'bg-indigo-600 text-white shadow-lg' : 'text-white border-b-2 border-indigo-500 pb-1';
            const inactiveClass = isMobile ? 'text-slate-400 hover:bg-slate-800' : 'hover:text-white';
            const baseClass = isMobile ? 'p-3 rounded-xl flex items-center gap-3 transition-all' : 'transition-all';

            if (isAdmin) {
                return `
                    <a href="dashboard.html" class="${baseClass} ${pageId==='dashboard' ? activeClass : inactiveClass}">${isMobile ? '<span class="material-symbols-outlined">dashboard</span>' : ''} Dashboard</a>
                    <a href="candidatos.html" class="${baseClass} ${pageId==='candidates' ? activeClass : inactiveClass}">${isMobile ? '<span class="material-symbols-outlined">groups</span>' : ''} Candidatos</a>
                    <a href="studio.html" class="${baseClass} ${pageId==='studio' ? activeClass : inactiveClass}">${isMobile ? '<span class="material-symbols-outlined">edit_note</span>' : ''} Estúdio</a>
                    <a href="ranking.html" class="${baseClass} ${pageId==='ranking' ? activeClass : inactiveClass}">${isMobile ? '<span class="material-symbols-outlined">military_tech</span>' : ''} Resultados</a>
                    <a href="configuracoes.html" class="${baseClass} ${pageId==='config' ? activeClass : inactiveClass}">${isMobile ? '<span class="material-symbols-outlined">settings</span>' : ''} Configurações</a>
                `;
            }
            return `
                <a href="portal.html" class="${baseClass} ${pageId==='portal' ? activeClass : inactiveClass}">${isMobile ? '<span class="material-symbols-outlined">person</span>' : ''} O Meu Desempenho</a>
                <a href="ranking.html" class="${baseClass} ${pageId==='ranking' ? activeClass : inactiveClass}">${isMobile ? '<span class="material-symbols-outlined">military_tech</span>' : ''} Pauta Geral</a>
            `;
        };

        // --- 1. LÓGICA DE ACTUALIZAÇÃO SEM PISCAR (FLICKER-FREE) ---
        const existingHeader = document.getElementById('main-header');
        if (existingHeader) {
            // Actualiza os textos básicos
            const nameEl = document.getElementById('nav-user-name');
            const roleEl = document.getElementById('nav-user-role');
            const footerRoleEl = document.getElementById('footer-user-role');
            
            if (nameEl) nameEl.innerText = userName.toUpperCase();
            if (roleEl) roleEl.innerText = `● Acesso ${userRole.toUpperCase()}`;
            if (footerRoleEl) footerRoleEl.innerText = `${userRole.toUpperCase()} ACCESS`;

            // RECONSTRÓI O MENU (Corrige o erro de sumir opções de Admin)
            const desktopNav = document.getElementById('desktop-nav-container');
            const mobileNav = document.getElementById('mobile-nav-container');
            if (desktopNav) desktopNav.innerHTML = getNavLinks(false);
            if (mobileNav) mobileNav.innerHTML = getNavLinks(true);
            
            return; 
        }

        // --- 2. MODO PÚBLICO (PROJEÇÃO EM TV) ---
        if (userRole === "public") {
            app.className = "bg-[#F4F7FA] antialiased text-slate-800 text-[12px] min-h-screen p-0";
            app.style.paddingTop = "0px";
            return; 
        }

        // Configuração inicial do Body
        app.className = "bg-[#F4F7FA] antialiased text-slate-800 text-[12px] min-h-screen pt-14 pb-10";

        const homeLink = isAdmin ? 'index.html' : 'portal.html';

        const layout = `
            <header id="main-header" class="fixed top-0 w-full z-[100] bg-[#0F172A] text-white h-14 flex items-center justify-between px-4 shadow-2xl border-b border-slate-800">
                <div class="flex items-center gap-4">
                    <button id="btnOpenMenu" class="lg:hidden p-2 hover:bg-slate-800 rounded-lg transition-all">
                        <span class="material-symbols-outlined">menu</span>
                    </button>
                    <div class="flex items-center gap-3 group cursor-pointer" onclick="window.location.href='${homeLink}'">
                        <img src="logo.png" alt="Logo SIGAP" class="h-8 w-auto object-contain">
                        <div class="h-6 w-[1px] bg-slate-700 hidden sm:block"></div>
                        <h1 class="font-bold tracking-tight text-sm hidden sm:block uppercase tracking-widest text-slate-200">SIGAP</h1>
                    </div>
                </div>

                <nav id="desktop-nav-container" class="hidden lg:flex gap-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    ${getNavLinks(false)}
                </nav>

                <div class="flex items-center gap-3 border-l border-slate-700 pl-4">
                    <div class="text-right hidden sm:block">
                        <p id="nav-user-name" class="text-[9px] font-black text-slate-200 leading-none mb-1">${userName.toUpperCase()}</p>
                        <p id="nav-user-role" class="text-[7px] text-emerald-400 font-bold leading-none uppercase animate-pulse">● Acesso ${userRole.toUpperCase()}</p>
                    </div>
                    
                    <button id="btnLogoutDesktop" class="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center hover:bg-red-600 transition-colors cursor-pointer group" title="Sair do Sistema">
                        <span class="material-symbols-outlined text-lg group-hover:rotate-180 transition-transform">logout</span>
                    </button>
                </div>
            </header>

            <div id="mobileDrawer" class="fixed inset-0 z-[110] bg-slate-900/60 backdrop-blur-md hidden transition-all">
                <aside class="w-72 h-full bg-[#0F172A] p-6 shadow-2xl flex flex-col transform -translate-x-full transition-transform duration-300" id="drawerAside">
                    <div class="flex justify-between items-center mb-10 border-b border-slate-800 pb-4 text-white font-black text-xs uppercase tracking-widest">
                        <img src="logo.png" class="h-6 w-auto">
                        <button id="btnCloseMenu" class="text-slate-400 p-1 hover:text-white"><span class="material-symbols-outlined">close</span></button>
                    </div>
                    <nav id="mobile-nav-container" class="flex flex-col gap-2 flex-1">
                        ${getNavLinks(true)}
                    </nav>
                    
                    <button id="btnLogoutMobile" class="mt-auto flex items-center justify-center gap-3 p-4 w-full bg-red-600/10 border border-red-600/20 text-red-500 rounded-2xl font-bold uppercase text-[10px] tracking-widest hover:bg-red-600 hover:text-white transition-all">
                        <span class="material-symbols-outlined text-sm">logout</span> Sair da Conta
                    </button>
                </aside>
            </div>

            <footer class="fixed bottom-0 w-full bg-white border-t border-slate-200 h-7 px-4 flex items-center justify-between text-[10px] text-slate-400 font-bold z-50">
                <div class="flex gap-4 items-center">
                    <span class="text-emerald-500 font-black tracking-widest">● SISTEMA OPERACIONAL</span>
                </div>
                <div class="flex gap-4">
                    <span id="footer-user-role">${userRole.toUpperCase()} ACCESS</span>
                    <span id="live-clock">00:00:00</span>
                </div>
            </footer>
        `;

        app.insertAdjacentHTML('afterbegin', layout);
        
        // --- LÓGICA DE INTERAÇÃO ---
        const drawer = document.getElementById('mobileDrawer');
        const aside = document.getElementById('drawerAside');

        document.getElementById('btnOpenMenu').onclick = () => {
            drawer.classList.remove('hidden');
            setTimeout(() => aside.classList.remove('-translate-x-full'), 10);
        };
        
        const closeMenu = () => {
            aside.classList.add('-translate-x-full');
            setTimeout(() => drawer.classList.add('hidden'), 300);
        };

        const closeBtn = document.getElementById('btnCloseMenu');
        if (closeBtn) closeBtn.onclick = closeMenu;
        drawer.onclick = (e) => { if (e.target === drawer) closeMenu(); };

        const handleLogout = () => {
            if(confirm("Deseja realmente encerrar a sua sessão no SIGAP?")) {
                logoutUser();
            }
        };

        document.getElementById('btnLogoutDesktop').onclick = handleLogout;
        document.getElementById('btnLogoutMobile').onclick = handleLogout;

        setInterval(() => { 
            const clock = document.getElementById('live-clock');
            if (clock) clock.innerText = new Date().toLocaleTimeString(); 
        }, 1000);
    }
};