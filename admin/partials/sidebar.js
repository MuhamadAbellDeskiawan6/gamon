(function () {
    const sidebarHost = document.querySelector('[data-admin-sidebar]');
    if (!sidebarHost) return;

    const normalizePath = (path) => (String(path || '').replace(/\/+$/, '').replace(/\.html$/, '')) || '/';
    const currentPath = normalizePath(window.location.pathname);

    const menuItems = [
        { href: '/admin/dashboard.html', label: 'Dashboard', icon: 'dashboard' },
        { href: '/admin/match-confirm.html', label: 'Balikan Mantan', icon: 'favorite' },
        { href: '/admin/ldr-frames.html', label: 'Frame Foto LDR', icon: 'photo_library' },
               { section: 'Poin Gamon' },
        { href: '/admin/points.html', label: 'Kelola Poin', icon: 'stars' }, { section: 'Marketplace Mantan' },
        { href: '/admin/marketplace.html', label: 'Ringkasan Marketplace', icon: 'storefront' },
        {
            href: '/admin/marketplace-products.html',
            label: 'Produk Marketplace',
            icon: 'inventory_2',
            alsoActive: ['/admin/marketplace-product-form.html']
        },
        { href: '/admin/marketplace-orders.html', label: 'Pesanan Marketplace', icon: 'receipt_long', orders: true },
        { href: '/admin/marketplace-sell.html', label: 'Penjualan dari User', icon: 'sell', sell: true },
        { href: '/admin/marketplace-chat.html', label: 'Chat Pembeli', icon: 'chat', chat: true },
        { section: 'Mantan x Lapar Chicken (Beta)' },
        { href: '/admin/lapar-chicken.html', label: 'Mantan x Lapar Chicken (Beta)', icon: 'lunch_dining' }
    ];
    menuItems.push(
        { section: 'Jasa Mantan (Beta)' },
        { href: '/admin/jasa.html', label: 'Layanan Jasa', icon: 'handyman' },
        { href: '/admin/jasa-orders.html', label: 'Pesanan Jasa', icon: 'receipt_long' },
        { href: '/admin/jasa-chat.html', label: 'Chat Jasa', icon: 'chat', jasaChat: true },
        { section: 'Baju QR' },
        { href: '/admin/qr-baju.html', label: 'Kelola Baju QR', icon: 'qr_code_2' },
        { section: 'Topup & PPOB' },
{ href: '/admin/topup.html', label: 'Topup Digiflazz', icon: 'bolt' }
    );
menuItems.push(
        { section: 'Rental Mantan' },
        { href: '/admin/rental-orders.html', label: 'Sewa Masuk', icon: 'event_available', rentalOrders: true },
        { href: '/admin/rental-items.html', label: 'Barang Rental', icon: 'inventory_2' },
        { href: '/admin/rental-chat.html', label: 'Chat Penyewa', icon: 'chat', rentalChat: true }
    );
menuItems.push(
        { section: 'Adopsi Mantan' },
        { href: '/admin/adopsi-pets.html', label: 'Hewan Adopsi', icon: 'pets', adopsiPets: true },
        { href: '/admin/adopsi-orders.html', label: 'Pengajuan Adopsi', icon: 'assignment', adopsiOrders: true }
    );
menuItems.push(
        { section: 'Menyasah Api' },
        { href: '/admin/menyasah.html', label: 'Kelola Menyasah Api', icon: 'fire_truck', siaga: true }
    );
    
    menuItems.push(
        { section: 'Event Kalsel' },
        { href: '/admin/events.html', label: 'Kelola Event', icon: 'celebration', events: true }
    );

    const menuMarkup = menuItems.map((item) => {
        if (item.section) {
            return `<p class="px-3 pb-1 pt-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">${item.section}</p>`;
        }

        const targets = [item.href, ...(item.alsoActive || [])].map(normalizePath);
        const isActive = targets.includes(currentPath);
        const classes = isActive
            ? 'flex items-center justify-between gap-2 rounded-xl bg-pink-600 px-3 py-2 text-sm font-semibold text-white'
            : 'flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100';
        const badge = item.rentalChat
            ? '<span data-admin-rental-chat-unread class="hidden rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white"></span>'
            : item.rentalOrders
                ? '<span data-admin-rental-orders class="hidden rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white"></span>'
                : item.adopsiPets
                    ? '<span data-admin-adopsi-pets class="hidden rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white"></span>'
                    : item.adopsiOrders
                        ? '<span data-admin-adopsi-orders class="hidden rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-bold text-white"></span>'
                        : item.chat
                            ? '<span data-admin-chat-unread class="hidden rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white"></span>'
                            : item.jasaChat
                                ? '<span data-admin-jasa-chat-unread class="hidden rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white"></span>'
                                : item.orders
                                    ? '<span data-admin-orders-unread class="hidden rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white"></span>'
                                    : item.sell
                                        ? '<span data-admin-sell-pending class="hidden rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-bold text-white"></span>'
                                        : item.siaga
                                            ? '<span data-admin-siaga-pending class="hidden rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white"></span>'
                                            : '';
        const icon = item.icon ? `<span class="material-symbols-outlined" style="font-size:20px">${item.icon}</span>` : '';
        const eventBadge = item.events
            ? '<span data-admin-events-pending class="hidden rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white"></span>'
            : '';
        return `<a href="${item.href}" class="${classes}"${isActive ? ' aria-current="page"' : ''}><span class="flex items-center gap-2">${icon}<span>${item.label}</span></span>${badge}${eventBadge}</a>`;
    }).join('');

    sidebarHost.outerHTML = `<aside class="border-r border-slate-200 bg-white p-4 lg:p-6">
        <div class="mb-6">
            <h1 class="text-lg font-bold text-pink-600">Gamon Space Admin</h1>
            <p class="mt-1 text-xs text-slate-500">Panel pengelolaan admin</p>
        </div>
        <nav class="space-y-1">${menuMarkup}</nav>
        <div class="mt-6 border-t border-slate-200 pt-4">
            <p id="adminEmail" class="mb-2 text-xs text-slate-500">Memeriksa sesi...</p>
            <button id="logoutButton" type="button" class="w-full rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-600 transition hover:bg-rose-100">Keluar Sesi</button>
        </div>
    </aside>`;

    document.getElementById('logoutButton').addEventListener('click', () => {
        if (typeof window.handleLogout === 'function') window.handleLogout();
    });

    // Lewat API, karena koleksi events tidak bisa dibaca langsung dari browser.
    const eventsBadge = document.querySelector('[data-admin-events-pending]');
    window.setEventsBadge = (events) => {
        const pending = events.filter((e) => e.status === 'pending').length;
        eventsBadge.textContent = pending > 99 ? '99+' : String(pending);
        eventsBadge.classList.toggle('hidden', pending === 0);
    };
    fetch('/api/admin/event-admin-list', { credentials: 'same-origin' })
        .then((res) => res.json())
        .then((json) => { if (json.success) window.setEventsBadge(json.data); })
        .catch((error) => console.error('[event admin] badge gagal:', error));

    const chatBadge = document.querySelector('[data-admin-chat-unread]');
    const jasaChatBadge = document.querySelector('[data-admin-jasa-chat-unread]');
    const ordersBadge = document.querySelector('[data-admin-orders-unread]');
    const sellBadge = document.querySelector('[data-admin-sell-pending]');
    const rentalChatBadge = document.querySelector('[data-admin-rental-chat-unread]');
    const rentalOrdersBadge = document.querySelector('[data-admin-rental-orders]');
    const adopsiPetsBadge = document.querySelector('[data-admin-adopsi-pets]');
    const adopsiOrdersBadge = document.querySelector('[data-admin-adopsi-orders]');
    const siagaBadge = document.querySelector('[data-admin-siaga-pending]');
    if (chatBadge || jasaChatBadge || ordersBadge || sellBadge || rentalChatBadge || rentalOrdersBadge || adopsiPetsBadge || adopsiOrdersBadge || siagaBadge) {
        import('/admin/admin-firebase.js').then(async ({ db, requireAdmin }) => {
            const access = await requireAdmin();
            if (!access) return;
            const { collection, onSnapshot, query, where, getCountFromServer } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
            const unsubs = [];
            if (chatBadge) {
                unsubs.push(onSnapshot(collection(db, 'marketplace_chats'), (snapshot) => {
                    // Setiap thread (per produk) dihitung; tidak lagi dibatasi buyerId === id.
                    const unread = snapshot.docs.reduce((total, thread) => {
                        return total + Math.max(0, Number(thread.data().unreadForAdmin || 0));
                    }, 0);
                    chatBadge.textContent = unread > 99 ? '99+' : String(unread);
                    chatBadge.classList.toggle('hidden', unread === 0);
                }, (error) => console.error('[marketplace chat admin] gagal memperbarui badge sidebar:', error)));
            }
            if (jasaChatBadge) {
                unsubs.push(onSnapshot(collection(db, 'jasa_chats'), (snapshot) => {
                    const unread = snapshot.docs.reduce((total, thread) => {
                        return total + Math.max(0, Number(thread.data().unreadForAdmin || 0));
                    }, 0);
                    jasaChatBadge.textContent = unread > 99 ? '99+' : String(unread);
                    jasaChatBadge.classList.toggle('hidden', unread === 0);
                }, (error) => console.error('[jasa chat admin] gagal memperbarui badge sidebar:', error)));
            }
            if (ordersBadge) {
                unsubs.push(onSnapshot(collection(db, 'marketplace_orders'), (snapshot) => {
                    const pending = snapshot.docs.filter((order) => order.data().status === 'paid').length;
                    ordersBadge.textContent = pending > 99 ? '99+' : String(pending);
                    ordersBadge.classList.toggle('hidden', pending === 0);
                }, (error) => console.error('[marketplace orders admin] gagal memperbarui badge sidebar:', error)));
            }if (rentalChatBadge) {
                unsubs.push(onSnapshot(collection(db, 'rental_chats'), (snapshot) => {
                    const unread = snapshot.docs.reduce((t, d) => t + Math.max(0, Number(d.data().unreadForAdmin || 0)), 0);
                    rentalChatBadge.textContent = unread > 99 ? '99+' : String(unread);
                    rentalChatBadge.classList.toggle('hidden', unread === 0);
                }, (error) => console.error('[rental chat admin] badge gagal:', error)));
            }
            if (rentalOrdersBadge) {
                unsubs.push(onSnapshot(collection(db, 'rental_orders'), (snapshot) => {
                    const pending = snapshot.docs.filter((d) => d.data().status === 'awaiting_confirmation').length;
                    rentalOrdersBadge.textContent = pending > 99 ? '99+' : String(pending);
                    rentalOrdersBadge.classList.toggle('hidden', pending === 0);
                }, (error) => console.error('[rental orders admin] badge gagal:', error)));
            }
            if (adopsiPetsBadge) {
                unsubs.push(onSnapshot(collection(db, 'adopsi_pets'), (snapshot) => {
                    const pending = snapshot.docs.filter((d) => d.data().approvalStatus === 'pending').length;
                    adopsiPetsBadge.textContent = pending > 99 ? '99+' : String(pending);
                    adopsiPetsBadge.classList.toggle('hidden', pending === 0);
                }, (error) => console.error('[adopsi pets admin] badge gagal:', error)));
            }
            if (adopsiOrdersBadge) {
                unsubs.push(onSnapshot(collection(db, 'adopsi_applications'), (snapshot) => {
                    const pending = snapshot.docs.filter((d) => d.data().followUps && ['d7', 'd30'].some((phase) => d.data().followUps?.[phase]?.status === 'pending')).length;
                    adopsiOrdersBadge.textContent = pending > 99 ? '99+' : String(pending);
                    adopsiOrdersBadge.classList.toggle('hidden', pending === 0);
                }, (error) => console.error('[adopsi orders admin] badge gagal:', error)));
            }            if (siagaBadge) {
                let pendingGroups = 0, pendingDrivers = 0;
                const paintSiaga = () => {
                    const total = pendingGroups + pendingDrivers;
                    siagaBadge.textContent = total > 99 ? '99+' : String(total);
                    siagaBadge.classList.toggle('hidden', total === 0);
                };
                unsubs.push(onSnapshot(query(collection(db, 'siaga_groups'), where('status', '==', 'pending')), (snapshot) => {
                    pendingGroups = snapshot.size; paintSiaga();
                }, (error) => console.error('[siaga admin] badge kelompok gagal:', error)));
                unsubs.push(onSnapshot(query(collection(db, 'siaga_drivers'), where('simStatus', '==', 'unverified')), (snapshot) => {
                    pendingDrivers = snapshot.size; paintSiaga();
                }, (error) => console.error('[siaga admin] badge SIM gagal:', error)));
            }
            if (sellBadge) {
                // Dihitung di server supaya foto (base64) tidak ikut terunduh hanya untuk badge.
                getCountFromServer(query(collection(db, 'marketplace_sell_requests'), where('status', '==', 'pending')))
                    .then((snap) => {
                        const pending = snap.data().count;
                        sellBadge.textContent = pending > 99 ? '99+' : String(pending);
                        sellBadge.classList.toggle('hidden', pending === 0);
                    })
                    .catch((error) => console.error('[marketplace sell admin] gagal memuat badge sidebar:', error));
            }
            window.addEventListener('beforeunload', () => unsubs.forEach((unsubscribe) => unsubscribe()), { once: true });
        }).catch((error) => console.error('[marketplace admin] badge sidebar gagal dimulai:', error));
    }
})();