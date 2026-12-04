/**
 * Sports store starter catalogue (India, generic items, MRP in ₹). Sports goods GST 5%;
 * apparel and footwear: 5% up to ₹2,500 a piece, 18% above (set per item).
 */
const sizes = (price, list = ['S', 'M', 'L', 'XL']) => list.map((s) => [s, price, { size: s }]);
const shoe = (price) => ['6', '7', '8', '9', '10', '11'].map((s) => [`UK ${s}`, price, { size: `UK ${s}` }]);

export default {
  key: 'SPORTS_STORE', slug: 'sports-store', name: 'Sports store', prefix: 'SP', engine: 'retail',
  kind: 'GOODS', tax: 'GST 5%', costRatio: 0.65, barcodes: true, barcodeCode: '13', stock: 15,
  categories: [
    { name: 'Cricket', color: '#1E3A8A', items: [
      ['Kashmir Willow Cricket Bat', 1800, { variants: [['Size 5', 1600], ['Size 6', 1700], ['Full size (SH)', 1800]] }],
      ['English Willow Cricket Bat', 9500, { stock: 5 }],
      ['Leather Cricket Ball', 650, { quick: true, stock: 30 }],
      ['Tennis Cricket Ball (Heavy)', 120, { quick: true, stock: 60 }],
      ['Batting Gloves', 1400, { variants: [['Youth', 1300], ['Men', 1400]] }],
      ['Batting Pads', 1900],
      ['Cricket Helmet', 1800],
      ['Wicket Stumps Set', 1200],
      ['Bat Grip', 150, { stock: 40 }],
      ['Cricket Kit Bag', 2200],
    ] },
    { name: 'Football', color: '#16A34A', items: [
      ['Football Size 5', 900, { quick: true }],
      ['Football Size 4', 750],
      ['Football Studs', 2200, { variants: shoe(2200) }],
      ['Shin Guards', 400],
      ['Goalkeeper Gloves', 900],
    ] },
    { name: 'Racquet sports', color: '#F97316', items: [
      ['Badminton Racquet (Aluminium)', 900],
      ['Badminton Racquet (Graphite)', 2800],
      ['Nylon Shuttlecock (6)', 450, { quick: true, stock: 40 }],
      ['Feather Shuttlecock (10)', 1100, { stock: 30 }],
      ['Badminton Net', 650],
      ['Tennis Racquet', 3500],
      ['Tennis Balls (3)', 450],
      ['Table Tennis Bat', 700],
      ['Table Tennis Balls (6)', 180],
      ['Racquet Grip Tape', 120, { stock: 40 }],
    ] },
    { name: 'Fitness', color: '#DC2626', items: [
      ['Yoga Mat 6 mm', 800, { quick: true }],
      ['Dumbbell 5 kg (pair)', 1400, { unit: 'pair' }],
      ['Dumbbell 2 kg (pair)', 650, { unit: 'pair' }],
      ['Resistance Band Set', 700],
      ['Skipping Rope', 250],
      ['Ab Roller Wheel', 600],
      ['Gym Gloves', 450, { variants: sizes(450, ['S', 'M', 'L']) }],
      ['Shaker Bottle 700 ml', 300],
      ['Hand Gripper', 250],
    ] },
    { name: 'Apparel', color: '#7C3AED', items: [
      ['Dri-Fit Training T-Shirt', 699, { variants: sizes(699) }],
      ['Sports Track Pants', 1199, { variants: sizes(1199) }],
      ['Running Shorts', 599, { variants: sizes(599) }],
      ['Cricket Whites Set', 1500, { variants: sizes(1500) }],
      ['Sports Socks (3 pairs)', 399],
      ['Sports Cap', 350],
    ] },
    { name: 'Footwear', color: '#0F172A', items: [
      ['Running Shoes', 2499, { variants: shoe(2499) }],
      ['Training Shoes', 3499, { tax: 'GST 18%', variants: shoe(3499) }],
      ['Badminton Court Shoes', 2299, { variants: shoe(2299) }],
      ['Cricket Spikes', 3200, { tax: 'GST 18%', variants: shoe(3200) }],
    ] },
    { name: 'Accessories', color: '#0891B2', items: [
      ['Sports Water Bottle 1 L', 350],
      ['Swimming Goggles', 450],
      ['Swimming Cap', 250],
      ['Knee Support', 400],
      ['Wrist Band (pair)', 150, { unit: 'pair' }],
      ['Gym Bag', 1100],
      ['Carrom Board (Standard)', 2400, { stock: 5 }],
      ['Chess Board Set', 450],
    ] },
  ],
};
