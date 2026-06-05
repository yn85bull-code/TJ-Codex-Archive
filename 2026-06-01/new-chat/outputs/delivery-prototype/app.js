const stores = [
  {
    id: "sushi-aoi",
    name: "鮨 あおい",
    category: "寿司",
    eta: "25-35分",
    fee: 280,
    rating: 4.8,
    image: "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=900&q=80",
    menu: [
      { id: "maguro", name: "まぐろ握りセット", price: 1480 },
      { id: "salmon", name: "サーモン親子丼", price: 1180 },
      { id: "miso", name: "あさり味噌汁", price: 280 }
    ]
  },
  {
    id: "curry-machi",
    name: "街角スパイスカレー",
    category: "カレー",
    eta: "20-30分",
    fee: 180,
    rating: 4.6,
    image: "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=900&q=80",
    menu: [
      { id: "keema", name: "温玉キーマカレー", price: 980 },
      { id: "butter", name: "バターチキンカレー", price: 1080 },
      { id: "lassi", name: "マンゴーラッシー", price: 420 }
    ]
  },
  {
    id: "ramen-ryu",
    name: "麺屋 竜",
    category: "ラーメン",
    eta: "30-40分",
    fee: 240,
    rating: 4.5,
    image: "https://images.unsplash.com/photo-1557872943-16a5ac26437e?auto=format&fit=crop&w=900&q=80",
    menu: [
      { id: "shoyu", name: "特製醤油ラーメン", price: 1120 },
      { id: "tantan", name: "濃厚担々麺", price: 1180 },
      { id: "gyoza", name: "焼き餃子 6個", price: 480 }
    ]
  },
  {
    id: "burger-yard",
    name: "Burger Yard",
    category: "バーガー",
    eta: "18-28分",
    fee: 220,
    rating: 4.7,
    image: "https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=900&q=80",
    menu: [
      { id: "cheese", name: "クラシックチーズバーガー", price: 1260 },
      { id: "avocado", name: "アボカドベーコンバーガー", price: 1480 },
      { id: "fries", name: "ポテト & ディップ", price: 520 }
    ]
  }
];

const categories = ["すべて", ...new Set(stores.map((store) => store.category))];
let activeCategory = "すべて";
let searchQuery = "";
let cart = [];
let trackingTimer = null;

const yen = new Intl.NumberFormat("ja-JP", {
  style: "currency",
  currency: "JPY",
  maximumFractionDigits: 0
});

const elements = {
  categoryTabs: document.querySelector("#categoryTabs"),
  searchInput: document.querySelector("#searchInput"),
  storeGrid: document.querySelector("#storeGrid"),
  cartItems: document.querySelector("#cartItems"),
  cartCount: document.querySelector("#cartCount"),
  clearCartButton: document.querySelector("#clearCartButton"),
  subtotal: document.querySelector("#subtotal"),
  deliveryFee: document.querySelector("#deliveryFee"),
  grandTotal: document.querySelector("#grandTotal"),
  orderButton: document.querySelector("#orderButton"),
  checkoutForm: document.querySelector("#checkoutForm"),
  addressInput: document.querySelector("#addressInput"),
  headerAddress: document.querySelector("#headerAddress"),
  quickOrderButton: document.querySelector("#quickOrderButton"),
  trackingPanel: document.querySelector("#trackingPanel"),
  trackingSteps: document.querySelector("#trackingSteps")
};

function renderCategories() {
  elements.categoryTabs.innerHTML = "";
  categories.forEach((category) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `tab${category === activeCategory ? " is-active" : ""}`;
    button.textContent = category;
    button.addEventListener("click", () => {
      activeCategory = category;
      render();
    });
    elements.categoryTabs.append(button);
  });
}

function renderStores() {
  const query = searchQuery.trim().toLowerCase();
  const visibleStores = stores.filter((store) => {
    const categoryMatch = activeCategory === "すべて" || store.category === activeCategory;
    const searchText = [store.name, store.category, ...store.menu.map((item) => item.name)].join(" ").toLowerCase();
    return categoryMatch && searchText.includes(query);
  });

  elements.storeGrid.innerHTML = "";

  visibleStores.forEach((store) => {
    const template = document.querySelector("#storeTemplate").content.cloneNode(true);
    const card = template.querySelector(".store-card");
    const image = template.querySelector("img");
    const title = template.querySelector("h2");
    const meta = template.querySelector(".store-meta");
    const rating = template.querySelector(".rating");
    const menuList = template.querySelector(".menu-list");

    card.dataset.store = store.id;
    image.src = store.image;
    image.alt = `${store.name}の料理`;
    title.textContent = store.name;
    meta.textContent = `${store.category}・${store.eta}・配達料 ${yen.format(store.fee)}`;
    rating.textContent = `★ ${store.rating}`;

    store.menu.forEach((item) => {
      const row = document.createElement("div");
      row.className = "menu-item";
      row.innerHTML = `
        <div>
          <strong>${item.name}</strong>
          <span>${yen.format(item.price)}</span>
        </div>
        <button type="button" aria-label="${item.name}を追加">+</button>
      `;
      row.querySelector("button").addEventListener("click", () => addToCart(store, item));
      menuList.append(row);
    });

    elements.storeGrid.append(template);
  });

  if (visibleStores.length === 0) {
    elements.storeGrid.innerHTML = '<p class="empty">該当するお店がありません。</p>';
  }
}

function addToCart(store, item) {
  const existing = cart.find((line) => line.storeId === store.id && line.id === item.id);
  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({ ...item, storeId: store.id, storeName: store.name, fee: store.fee, quantity: 1 });
  }
  resetTracking();
  renderCart();
}

function changeQuantity(index, amount) {
  cart[index].quantity += amount;
  cart = cart.filter((line) => line.quantity > 0);
  resetTracking();
  renderCart();
}

function getTotals() {
  const subtotal = cart.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const deliveryFee = cart.length ? Math.max(...cart.map((line) => line.fee)) : 0;
  return { subtotal, deliveryFee, grandTotal: subtotal + deliveryFee };
}

function renderCart() {
  elements.cartItems.innerHTML = "";
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);

  elements.cartCount.textContent = itemCount ? `${itemCount}点の商品` : "商品がありません";
  elements.orderButton.disabled = itemCount === 0;

  if (!itemCount) {
    elements.cartItems.innerHTML = '<p class="empty">商品を追加するとここに表示されます。</p>';
  }

  cart.forEach((line, index) => {
    const row = document.createElement("div");
    row.className = "cart-line";
    row.innerHTML = `
      <div>
        <strong>${line.name}</strong>
        <span>${line.storeName}・${yen.format(line.price)}</span>
      </div>
      <div class="qty">
        <button class="qty-button" type="button" aria-label="数量を減らす">−</button>
        <span>${line.quantity}</span>
        <button class="qty-button" type="button" aria-label="数量を増やす">+</button>
      </div>
    `;
    const [minus, plus] = row.querySelectorAll("button");
    minus.addEventListener("click", () => changeQuantity(index, -1));
    plus.addEventListener("click", () => changeQuantity(index, 1));
    elements.cartItems.append(row);
  });

  const totals = getTotals();
  elements.subtotal.textContent = yen.format(totals.subtotal);
  elements.deliveryFee.textContent = yen.format(totals.deliveryFee);
  elements.grandTotal.textContent = yen.format(totals.grandTotal);
}

function submitOrder(event) {
  event.preventDefault();
  if (!cart.length) return;

  elements.headerAddress.textContent = elements.addressInput.value.replace(/\s+/g, " ").trim();
  elements.orderButton.textContent = "注文済み";
  elements.orderButton.disabled = true;
  startTracking();
}

function startTracking() {
  const steps = ["注文を受付", "店舗が調理中", "配達員が受け取り", "まもなく到着"];
  let activeStep = 0;
  elements.trackingPanel.hidden = false;

  const paint = () => {
    elements.trackingSteps.innerHTML = "";
    steps.forEach((step, index) => {
      const li = document.createElement("li");
      li.className = index <= activeStep ? "is-done" : "";
      li.textContent = step;
      elements.trackingSteps.append(li);
    });
  };

  paint();
  clearInterval(trackingTimer);
  trackingTimer = setInterval(() => {
    activeStep += 1;
    paint();
    if (activeStep === steps.length - 1) {
      clearInterval(trackingTimer);
    }
  }, 1400);
}

function resetTracking() {
  clearInterval(trackingTimer);
  elements.trackingPanel.hidden = true;
  elements.orderButton.textContent = "注文する";
}

function render() {
  renderCategories();
  renderStores();
  renderCart();
}

elements.searchInput.addEventListener("input", (event) => {
  searchQuery = event.target.value;
  renderStores();
});

elements.clearCartButton.addEventListener("click", () => {
  cart = [];
  resetTracking();
  renderCart();
});

elements.checkoutForm.addEventListener("submit", submitOrder);

elements.quickOrderButton.addEventListener("click", () => {
  addToCart(stores[1], stores[1].menu[0]);
  addToCart(stores[1], stores[1].menu[2]);
});

render();
