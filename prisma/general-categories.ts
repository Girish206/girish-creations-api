// The general (shared) expense categories everyone picks from. The broad
// ones ("Transport", "Food & Dining") come first in each group; the
// specific ones beside them ("Fuel", "Snacks & Beverages") are for people
// who want more detail. `icon` is a Font Awesome class.
//
// `from` lists the older, detailed categories a broad one replaced, used
// once by generalise-categories.ts to fold them in. A name that is now a
// category of its own is left out of every `from` (see the end of this
// file), so that script never folds it away again.
const LIST: { name: string; icon: string; from?: string[] }[] = [
  // Food
  { name: "Food & Dining", icon: "fa-utensils", from: ["Dining Out", "Food Delivery"] },
  { name: "Snacks & Beverages", icon: "fa-cookie-bite" },
  { name: "Coffee & Tea", icon: "fa-mug-hot" },
  { name: "Alcohol & Drinks", icon: "fa-wine-glass" },
  { name: "Groceries", icon: "fa-basket-shopping" },
  { name: "Vegetables & Fruits", icon: "fa-carrot" },
  { name: "Milk & Dairy", icon: "fa-cow" },
  { name: "Meat & Fish", icon: "fa-drumstick-bite" },
  { name: "Bakery", icon: "fa-bread-slice" },
  { name: "Desserts & Ice Cream", icon: "fa-ice-cream" },

  // Home
  { name: "Housing", icon: "fa-house" },
  { name: "Rent", icon: "fa-key" },
  { name: "Maintenance & Society", icon: "fa-building" },
  { name: "Home Repairs", icon: "fa-hammer" },
  { name: "Household", icon: "fa-couch" },
  { name: "Household Supplies", icon: "fa-soap" },
  { name: "Furniture & Decor", icon: "fa-couch", from: ["Furniture & Appliances"] },
  { name: "Appliances", icon: "fa-plug" },
  { name: "Domestic Help", icon: "fa-house-user" },
  { name: "Laundry & Dry Cleaning", icon: "fa-jug-detergent" },
  { name: "Gardening & Plants", icon: "fa-seedling" },

  // Bills
  { name: "Bills & Utilities", icon: "fa-bolt" },
  { name: "Electricity", icon: "fa-bolt" },
  { name: "Water", icon: "fa-droplet" },
  { name: "Gas / LPG", icon: "fa-fire-flame-simple" },
  { name: "Mobile Recharge", icon: "fa-mobile-screen" },
  { name: "Internet & Broadband", icon: "fa-wifi" },
  { name: "DTH / Cable TV", icon: "fa-satellite-dish" },
  { name: "Subscriptions", icon: "fa-tv", from: ["Subscriptions (OTT, Apps)"] },
  { name: "Software & Apps", icon: "fa-laptop-code", from: ["Software & Tools"] },

  // Getting around
  { name: "Transport", icon: "fa-car" },
  { name: "Fuel", icon: "fa-gas-pump" },
  { name: "Cab & Auto", icon: "fa-taxi" },
  { name: "Public Transport", icon: "fa-bus" },
  { name: "Parking & Tolls", icon: "fa-square-parking" },
  { name: "Vehicle Service & Repairs", icon: "fa-screwdriver-wrench", from: ["Vehicle Maintenance"] },

  // Health
  { name: "Health & Fitness", icon: "fa-heart-pulse" },
  { name: "Medicines", icon: "fa-pills" },
  { name: "Doctor & Hospital", icon: "fa-user-doctor" },
  { name: "Lab Tests", icon: "fa-flask" },
  { name: "Dental Care", icon: "fa-tooth" },
  { name: "Eye Care", icon: "fa-glasses" },
  { name: "Fitness & Gym", icon: "fa-dumbbell" },
  { name: "Sports", icon: "fa-futbol" },

  // Shopping
  { name: "Shopping", icon: "fa-bag-shopping" },
  { name: "Clothing", icon: "fa-shirt", from: ["Clothing & Footwear"] },
  { name: "Footwear", icon: "fa-shoe-prints" },
  { name: "Accessories", icon: "fa-clock" },
  { name: "Jewellery", icon: "fa-gem" },
  { name: "Electronics & Gadgets", icon: "fa-laptop" },
  { name: "Online Shopping", icon: "fa-box" },

  // Personal care
  { name: "Personal Care", icon: "fa-spa" },
  { name: "Salon & Grooming", icon: "fa-scissors", from: ["Personal Care & Salon"] },
  { name: "Cosmetics & Toiletries", icon: "fa-pump-soap" },

  // Learning
  { name: "Education", icon: "fa-graduation-cap" },
  { name: "School & College Fees", icon: "fa-school", from: ["Education & School Fees"] },
  { name: "Tuition & Coaching", icon: "fa-chalkboard-user" },
  { name: "Books & Stationery", icon: "fa-book" },
  { name: "Online Courses", icon: "fa-certificate", from: ["Books & Courses"] },

  // Family
  { name: "Family & Kids", icon: "fa-baby" },
  { name: "Childcare", icon: "fa-baby-carriage" },
  { name: "Toys & Games", icon: "fa-puzzle-piece" },
  { name: "Elderly Care", icon: "fa-person-cane" },
  { name: "Family Support", icon: "fa-people-roof" },
  { name: "Pets", icon: "fa-paw" },

  // Fun
  { name: "Entertainment", icon: "fa-film" },
  { name: "Movies", icon: "fa-ticket", from: ["Entertainment & Movies"] },
  { name: "Events & Concerts", icon: "fa-music" },
  { name: "Gaming", icon: "fa-gamepad" },
  { name: "Hobbies", icon: "fa-palette" },

  // Travel
  { name: "Travel", icon: "fa-suitcase-rolling", from: ["Travel & Vacation"] },
  { name: "Flights", icon: "fa-plane" },
  { name: "Trains & Buses", icon: "fa-train" },
  { name: "Hotels & Stays", icon: "fa-hotel" },
  { name: "Sightseeing & Activities", icon: "fa-camera" },
  { name: "Visa & Passport", icon: "fa-passport" },

  // Giving and occasions
  { name: "Gifts & Donations", icon: "fa-gift" },
  { name: "Gifts", icon: "fa-gift" },
  { name: "Donations & Charity", icon: "fa-hand-holding-heart" },
  { name: "Festivals & Celebrations", icon: "fa-champagne-glasses" },
  { name: "Weddings & Functions", icon: "fa-ring" },
  { name: "Religious & Pooja", icon: "fa-place-of-worship" },
  { name: "Flowers", icon: "fa-leaf" },

  // Money
  { name: "Insurance", icon: "fa-shield-heart" },
  { name: "Health Insurance", icon: "fa-house-medical" },
  { name: "Life Insurance", icon: "fa-umbrella" },
  { name: "Vehicle Insurance", icon: "fa-car-burst" },
  { name: "Loans & EMIs", icon: "fa-credit-card", from: ["Loan EMI (Personal)"] },
  { name: "Credit Card Bill", icon: "fa-money-check" },
  { name: "Home Loan EMI", icon: "fa-house-chimney" },
  { name: "Vehicle Loan EMI", icon: "fa-car-side" },
  { name: "Personal Loan EMI", icon: "fa-hand-holding-dollar" },
  { name: "Education Loan EMI", icon: "fa-user-graduate" },
  { name: "ATM Withdrawal", icon: "fa-money-bill-wave" },
  { name: "Investments", icon: "fa-chart-line" },
  { name: "Gold & Silver", icon: "fa-coins" },
  { name: "Taxes & Fees", icon: "fa-file-invoice-dollar", from: ["Taxes"] },
  { name: "Income Tax", icon: "fa-landmark" },
  { name: "Bank Charges", icon: "fa-building-columns", from: ["Bank Charges & Fees"] },
  { name: "Fines & Penalties", icon: "fa-gavel" },
  { name: "Legal & Professional", icon: "fa-scale-balanced" },

  // Everything else
  { name: "Work", icon: "fa-briefcase", from: ["Office & Work Expenses"] },
  { name: "Office Supplies", icon: "fa-paperclip" },
  { name: "Printing & Photocopy", icon: "fa-print" },
  { name: "Courier & Postage", icon: "fa-truck-fast" },
  { name: "Moving & Shifting", icon: "fa-truck-moving" },
  { name: "Smoking & Tobacco", icon: "fa-smoking" },
  { name: "Other", icon: "fa-tags", from: ["Miscellaneous"] },
];

const own = new Set(LIST.map(({ name }) => name.trim().toLowerCase()));

export const GENERAL_CATEGORIES: { name: string; icon: string; from: string[] }[] = LIST.map((category) => ({
  ...category,
  from: (category.from ?? []).filter((name) => !own.has(name.trim().toLowerCase())),
}));
