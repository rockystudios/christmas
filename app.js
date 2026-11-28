/* Giftly — Christmas wishlist app */
(function () {
  "use strict";

  const SUPABASE_URL = "https://bfsurhrzvipayckfsukz.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_Mrvplnv9a1T_DRuu-mptDQ_2v-zih3m";
  const client = window.supabase && window.supabase.createClient
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

  const app = document.getElementById("app");
  const accountNav = document.getElementById("accountNav");
  const connectionStatus = document.getElementById("connectionStatus");
  const toastElement = document.getElementById("toast");
  let currentUser = null;
  let currentProfile = null;
  let activeProfile = null;
  let authMode = "signup";
  let toastTimer = null;

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[char];
    });
  }

  function safeUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch (_) { return ""; }
  }

  function money(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0) return "Price TBD";
    return amount.toLocaleString("en-US", {style:"currency",currency:"USD"});
  }

  function toast(message) {
    toastElement.textContent = message;
    toastElement.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastElement.classList.remove("show"); }, 2800);
  }

  function setConnection(kind, message) {
    connectionStatus.className = "connection " + kind;
    connectionStatus.querySelector("span").textContent = message;
  }

  function setAccountNav() {
    if (!currentUser) {
      accountNav.innerHTML = '<button class="btn btn-secondary btn-small" data-action="show-auth">Log in</button>';
      return;
    }
    const avatar = safeUrl(currentProfile && currentProfile.avatar_url) || "https://placehold.co/80x80/202d40/ffffff?text=+";
    accountNav.innerHTML = '<div class="account-chip"><img src="' + escapeHtml(avatar) + '" alt=""><span>' +
      escapeHtml(currentProfile && currentProfile.full_name || "Your account") + '</span><button class="btn btn-quiet btn-small" data-action="logout">Log out</button></div>';
  }

  async function loadProfile(userId) {
    const result = await client.from("profiles").select("id,full_name,avatar_url,background_url").eq("id", userId).maybeSingle();
    if (result.error) throw result.error;
    return result.data;
  }

  async function refreshSession() {
    if (!client) {
      setConnection("offline", "Supabase unavailable");
      renderAuth("signup");
      return;
    }
    try {
      const result = await client.auth.getSession();
      if (result.error) throw result.error;
      currentUser = result.data.session ? result.data.session.user : null;
      if (currentUser) {
        currentProfile = await loadProfile(currentUser.id);
        if (!currentProfile) {
          const name = currentUser.user_metadata && currentUser.user_metadata.full_name || "New member";
          const inserted = await client.from("profiles").upsert({id:currentUser.id,full_name:name},{onConflict:"id"}).select().single();
          if (inserted.error) throw inserted.error;
          currentProfile = inserted.data;
        }
        setConnection("online", "Connected");
        setAccountNav();
        renderHome();
      } else {
        currentProfile = null;
        setConnection("online", "Ready");
        setAccountNav();
        renderAuth("signup");
      }
    } catch (error) {
      console.error("Startup error:", error);
      setConnection("offline", "Connection error");
      renderError("Could not load your account. " + error.message);
    }
  }

  function renderError(message) {
    app.innerHTML = '<div class="empty-state"><strong>Something went wrong</strong>' + escapeHtml(message) + '</div>';
  }

  function renderAuth(mode) {
    authMode = mode || "signup";
    const signup = authMode === "signup";
    app.innerHTML =
      '<section class="hero"><div class="eyebrow">✦ Christmas 2026 ✦</div><h1>Your gifts.<br><span>Your people.</span></h1><p>Make a wishlist, find your friends, and make someone&#39;s Christmas.</p></section>' +
      '<section class="panel auth-wrap"><div class="auth-tabs"><button class="' + (signup ? "active" : "") + '" data-action="auth-tab" data-mode="signup">Create account</button><button class="' + (!signup ? "active" : "") + '" data-action="auth-tab" data-mode="login">Log in</button></div>' +
      '<h2>' + (signup ? "Join the gift list 🎁" : "Welcome back 🎄") + '</h2><p class="subtext">' + (signup ? "Create your account to start building your wishlist." : "Log in to see your wishlist and friends.") + '</p>' +
      '<form id="authForm">' +
      (signup ? '<div class="field"><label for="fullName">FULL NAME</label><input id="fullName" name="fullName" autocomplete="name" maxlength="80" required placeholder="Your first and last name"></div>' : '') +
      '<div class="field"><label for="email">EMAIL</label><input id="email" name="email" type="email" autocomplete="email" required placeholder="you@example.com"></div>' +
      '<div class="field"><label for="password">PASSWORD</label><input id="password" name="password" type="password" autocomplete="' + (signup ? "new-password" : "current-password") + '" minlength="8" required placeholder="At least 8 characters"></div>' +
      '<p id="authError" class="form-error"></p><button class="btn btn-primary btn-block" type="submit">' + (signup ? "Create my account →" : "Log in →") + '</button></form>' +
      '<p class="form-note">Passwords are securely handled by Supabase Authentication. Never share your password with anyone.</p></section>';
  }

  function renderHome() {
    setAccountNav();
    app.innerHTML =
      '<section class="hero"><div class="eyebrow">✦ Your Christmas starts here ✦</div><h1>Make a little<br><span>Christmas magic.</span></h1><p>Build your wishlist, discover your friends, and find the perfect present.</p></section>' +
      '<div class="toolbar"><h2>🎁 Discover people</h2><div class="toolbar-actions"><button class="btn btn-secondary" data-action="my-page">My wishlist</button><button class="btn btn-primary" data-action="add-gift">＋ Add a gift</button></div></div>' +
      '<form class="searchbar" id="searchForm"><input id="searchPeople" type="search" placeholder="Search people by full name…" autocomplete="off"><button class="btn btn-primary" type="submit">Search</button></form>' +
      '<div class="section-heading"><h2 id="peopleHeading">People on Giftly</h2><span class="muted" id="peopleCount"></span></div><section class="people-grid" id="peopleGrid"><div class="empty-state">Loading people…</div></section>';
    loadPeople("");
  }

  async function loadPeople(searchTerm) {
    const grid = document.getElementById("peopleGrid");
    if (!grid) return;
    grid.innerHTML = '<div class="empty-state">Finding people…</div>';
    try {
      let query = client.from("profiles").select("id,full_name,avatar_url,background_url").order("full_name").limit(60);
      if (searchTerm) query = query.ilike("full_name", "%" + searchTerm.replace(/[%_]/g, "") + "%");
      const result = await query;
      if (result.error) throw result.error;
      document.getElementById("peopleCount").textContent = result.data.length + " people";
      document.getElementById("peopleHeading").textContent = searchTerm ? "Search results" : "People on Giftly";
      if (!result.data.length) {
        grid.innerHTML = '<div class="empty-state"><strong>No people found</strong>Try another name or invite your friends to join.</div>';
        return;
      }
      grid.innerHTML = result.data.map(function (person) {
        const avatar = safeUrl(person.avatar_url) || "https://placehold.co/120x120/202d40/ffffff?text=+";
        const cover = safeUrl(person.background_url);
        return '<article class="person-card"><div class="person-cover" style="' + (cover ? "background-image:url(&quot;" + escapeHtml(cover) + "&quot;)" : "") + '"></div><div class="person-info"><img class="avatar" src="' + escapeHtml(avatar) + '" alt=""><h3>' + escapeHtml(person.full_name) + '</h3><button class="btn btn-secondary btn-block" data-action="view-profile" data-id="' + escapeHtml(person.id) + '">View wishlist →</button></div></article>';
      }).join("");
    } catch (error) {
      console.error(error);
      grid.innerHTML = '<div class="empty-state"><strong>Could not load people</strong>' + escapeHtml(error.message) + '</div>';
    }
  }

  async function renderProfile(userId) {
    try {
      const profile = userId === currentUser.id ? currentProfile : await loadProfile(userId);
      if (!profile) throw new Error("That profile could not be found.");
      activeProfile = profile;
      const isOwner = profile.id === currentUser.id;
      const cover = safeUrl(profile.background_url);
      const avatar = safeUrl(profile.avatar_url) || "https://placehold.co/160x160/202d40/ffffff?text=+";
      app.innerHTML =
        '<div class="toolbar"><button class="btn btn-quiet" data-action="home">← Discover people</button><div class="toolbar-actions">' +
        (isOwner ? '<button class="btn btn-secondary" data-action="edit-profile">Edit page</button><button class="btn btn-primary" data-action="add-gift">＋ Add a gift</button>' : '') +
        '</div></div>' +
        '<section class="profile-hero" style="' + (cover ? "background-image:linear-gradient(120deg,rgba(9,13,20,.25),rgba(9,13,20,.8)),url(&quot;" + escapeHtml(cover) + "&quot;)" : "") + '"><div class="profile-heading"><img class="profile-avatar" src="' + escapeHtml(avatar) + '" alt=""><div><h1>' + escapeHtml(profile.full_name) + '</h1><p>' + (isOwner ? "Your Christmas wishlist" : "Christmas wishlist") + '</p></div></div></section>' +
        '<div class="section-heading"><h2>🎁 The wishlist</h2><span class="muted" id="giftCount"></span></div><section class="gift-grid" id="giftGrid"><div class="empty-state">Loading wishlist…</div></section>';
      await loadGifts(profile.id, isOwner);
    } catch (error) {
      console.error(error);
      app.innerHTML = '<div class="empty-state"><strong>Profile unavailable</strong>' + escapeHtml(error.message) + '<p><button class="btn btn-secondary" data-action="home">Back home</button></p></div>';
    }
  }

  async function loadGifts(ownerId, isOwner) {
    const grid = document.getElementById("giftGrid");
    if (!grid) return;
    try {
      const result = await client.rpc("get_wishlist_items", {wishlist_owner_id:ownerId});
      if (result.error) throw result.error;
      const gifts = result.data || [];
      document.getElementById("giftCount").textContent = gifts.length + " gifts";
      if (!gifts.length) {
        grid.innerHTML = '<div class="empty-state"><strong>' + (isOwner ? "Your wishlist is waiting!" : "No gifts added yet") + '</strong>' + (isOwner ? "Add your first gift and let the magic begin." : "Check back later for new ideas.") + '</div>';
        return;
      }
      grid.innerHTML = gifts.map(function (gift) {
        const image = safeUrl(gift.image_url) || "https://placehold.co/700x420/182333/ffffff?text=Gift";
        const link = safeUrl(gift.product_url);
        const claimed = Boolean(gift.is_claimed);
        return '<article class="gift-card"><div class="gift-image"><img src="' + escapeHtml(image) + '" alt="' + escapeHtml(gift.title) + '" loading="lazy"></div><div class="gift-body"><h3>' + escapeHtml(gift.title) + '</h3><p class="gift-description">' + escapeHtml(gift.description || "A little something for Christmas.") + '</p><div class="gift-meta"><span class="gift-price">' + money(gift.price) + '</span>' + (claimed ? '<span class="claimed-tag">✓ CLAIMED</span>' : '') + '</div><div class="gift-actions">' +
          (link ? '<a class="btn btn-secondary" href="' + escapeHtml(link) + '" target="_blank" rel="noopener noreferrer">View gift ↗</a>' : '') +
          (isOwner ? '<button class="btn btn-quiet" data-action="delete-gift" data-id="' + escapeHtml(gift.id) + '">Delete</button>' : (!claimed ? '<button class="btn btn-green" data-action="claim-gift" data-id="' + escapeHtml(gift.id) + '">I’ll buy this!</button>' : '')) +
          '</div></div></article>';
      }).join("");
    } catch (error) {
      console.error(error);
      grid.innerHTML = '<div class="empty-state"><strong>Wishlist could not load</strong>' + escapeHtml(error.message) + '</div>';
    }
  }

  function showModal(title, content) {
    const existing = document.getElementById("modalBackdrop");
    if (existing) existing.remove();
    const backdrop = document.createElement("div");
    backdrop.id = "modalBackdrop";
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = '<section class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>' + title + '</h2><button class="close-btn" data-action="close-modal" aria-label="Close">×</button></div>' + content + '</section>';
    backdrop.addEventListener("click", function (event) { if (event.target === backdrop) backdrop.remove(); });
    document.body.appendChild(backdrop);
  }

  function showGiftModal() {
    showModal("Add a present 🎁",
      '<form id="giftForm"><div class="field"><label>GIFT NAME</label><input name="title" maxlength="100" required placeholder="What do you want?"></div>' +
      '<div class="field"><label>PRICE (USD)</label><input name="price" type="number" min="0" max="100000" step="0.01" required placeholder="25.00"></div>' +
      '<div class="field"><label>IMAGE URL</label><input name="image_url" type="url" placeholder="https://…"></div>' +
      '<div class="field"><label>SHOPPING LINK</label><input name="product_url" type="url" placeholder="https://…"></div>' +
      '<div class="field"><label>DESCRIPTION (OPTIONAL)</label><textarea name="description" maxlength="500" placeholder="Color, size, details…"></textarea></div>' +
      '<p id="giftError" class="form-error"></p><button class="btn btn-primary btn-block" type="submit">Add to my wishlist →</button></form>');
  }

  function showProfileModal() {
    showModal("Customize your page ✨",
      '<form id="profileForm"><div class="field"><label>FULL NAME</label><input name="full_name" maxlength="80" required value="' + escapeHtml(currentProfile.full_name || "") + '"></div>' +
      '<div class="field"><label>PROFILE IMAGE URL</label><input name="avatar_url" type="url" value="' + escapeHtml(currentProfile.avatar_url || "") + '" placeholder="https://…"></div>' +
      '<div class="field"><label>PAGE BACKGROUND IMAGE URL</label><input name="background_url" type="url" value="' + escapeHtml(currentProfile.background_url || "") + '" placeholder="https://…"></div>' +
      '<p id="profileError" class="form-error"></p><button class="btn btn-primary btn-block" type="submit">Save my page</button></form>');
  }

  async function handleAuthSubmit(form) {
    const data = new FormData(form);
    const email = String(data.get("email") || "").trim();
    const password = String(data.get("password") || "");
    const errorBox = document.getElementById("authError");
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = "Please wait…";
    errorBox.textContent = "";
    try {
      if (authMode === "signup") {
        const fullName = String(data.get("fullName") || "").trim();
        if (!fullName) throw new Error("Enter your full name.");
        const result = await client.auth.signUp({email:email,password:password,options:{data:{full_name:fullName}}});
        if (result.error) throw result.error;
        if (result.data.session) {
          currentUser = result.data.user;
          const saved = await client.from("profiles").upsert({id:currentUser.id,full_name:fullName},{onConflict:"id"}).select().single();
          if (saved.error) throw saved.error;
          currentProfile = saved.data;
          toast("Account created! Welcome to Giftly 🎄");
          setAccountNav();
          renderHome();
        } else {
          errorBox.textContent = "Account created! Check your email to confirm, then log in.";
          button.disabled = false;
          button.textContent = "Create my account →";
        }
      } else {
        const result = await client.auth.signInWithPassword({email:email,password:password});
        if (result.error) throw result.error;
        await refreshSession();
        toast("Welcome back!");
      }
    } catch (error) {
      errorBox.textContent = error.message || "Something went wrong.";
      button.disabled = false;
      button.textContent = authMode === "signup" ? "Create my account →" : "Log in →";
    }
  }

  async function handleGiftSubmit(form) {
    const data = new FormData(form);
    const title = String(data.get("title") || "").trim();
    const price = Number(data.get("price"));
    const imageUrl = String(data.get("image_url") || "").trim();
    const productUrl = String(data.get("product_url") || "").trim();
    const errorBox = document.getElementById("giftError");
    if (!title || !Number.isFinite(price) || price < 0) {
      errorBox.textContent = "Add a gift name and a valid price.";
      return;
    }
    if ((imageUrl && !safeUrl(imageUrl)) || (productUrl && !safeUrl(productUrl))) {
      errorBox.textContent = "Image and shopping links must be valid http or https URLs.";
      return;
    }
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const result = await client.from("wishlist_items").insert({
        owner_id:currentUser.id,title:title,price:price,
        image_url:imageUrl || null,product_url:productUrl || null,
        description:String(data.get("description") || "").trim() || null
      });
      if (result.error) throw result.error;
      document.getElementById("modalBackdrop").remove();
      toast("Present added to your wishlist!");
      renderProfile(currentUser.id);
    } catch (error) {
      errorBox.textContent = error.message;
      button.disabled = false;
    }
  }

  async function handleProfileSubmit(form) {
    const data = new FormData(form);
    const fullName = String(data.get("full_name") || "").trim();
    const avatar = String(data.get("avatar_url") || "").trim();
    const background = String(data.get("background_url") || "").trim();
    const errorBox = document.getElementById("profileError");
    if (!fullName || (avatar && !safeUrl(avatar)) || (background && !safeUrl(background))) {
      errorBox.textContent = "Enter a name and valid image URLs.";
      return;
    }
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const result = await client.from("profiles").update({full_name:fullName,avatar_url:avatar || null,background_url:background || null}).eq("id",currentUser.id).select().single();
      if (result.error) throw result.error;
      currentProfile = result.data;
      document.getElementById("modalBackdrop").remove();
      setAccountNav();
      toast("Your page has been updated!");
      renderProfile(currentUser.id);
    } catch (error) {
      errorBox.textContent = error.message;
      button.disabled = false;
    }
  }

  async function claimGift(itemId) {
    if (!confirm("Claim this present? Other people will see that it’s taken, but the wishlist owner will not see who claimed it.")) return;
    try {
      const result = await client.rpc("claim_wishlist_item", {wishlist_item_id:itemId});
      if (result.error) throw result.error;
      if (!result.data) {
        toast("Someone already claimed this gift.");
      } else {
        toast("You claimed this gift. You are a legend! 🎁");
      }
      if (activeProfile) renderProfile(activeProfile.id);
    } catch (error) {
      toast("Could not claim gift: " + error.message);
    }
  }

  async function deleteGift(itemId) {
    if (!confirm("Remove this gift from your wishlist?")) return;
    const result = await client.from("wishlist_items").delete().eq("id",itemId).eq("owner_id",currentUser.id);
    if (result.error) { toast("Could not delete: " + result.error.message); return; }
    toast("Gift removed.");
    renderProfile(currentUser.id);
  }

  document.addEventListener("click", async function (event) {
    const control = event.target.closest("[data-action]");
    if (!control) return;
    const action = control.dataset.action;
    if (action === "auth-tab") renderAuth(control.dataset.mode);
    if (action === "show-auth") renderAuth("login");
    if (action === "home") renderHome();
    if (action === "my-page" || action === "edit-profile") {
      if (action === "edit-profile") showProfileModal();
      else renderProfile(currentUser.id);
    }
    if (action === "add-gift") showGiftModal();
    if (action === "close-modal") document.getElementById("modalBackdrop")?.remove();
    if (action === "view-profile") renderProfile(control.dataset.id);
    if (action === "claim-gift") claimGift(control.dataset.id);
    if (action === "delete-gift") deleteGift(control.dataset.id);
    if (action === "logout") {
      const result = await client.auth.signOut();
      if (result.error) { toast(result.error.message); return; }
      currentUser = null; currentProfile = null; activeProfile = null;
      setAccountNav(); renderAuth("login"); toast("Logged out.");
    }
  });

  document.addEventListener("submit", function (event) {
    event.preventDefault();
    if (event.target.id === "authForm") handleAuthSubmit(event.target);
    if (event.target.id === "searchForm") {
      const term = document.getElementById("searchPeople").value.trim();
      loadPeople(term);
    }
    if (event.target.id === "giftForm") handleGiftSubmit(event.target);
    if (event.target.id === "profileForm") handleProfileSubmit(event.target);
  });

  if (client) {
    client.auth.onAuthStateChange(function (event, session) {
      if (event === "SIGNED_OUT") {
        currentUser = null; currentProfile = null; setAccountNav(); renderAuth("login");
      }
    });
  }

  refreshSession();
})();
