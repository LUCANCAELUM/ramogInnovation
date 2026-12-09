import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// In-memory store replacing PHP mail() / stateless handlers
const bookings = [];
const contacts = [];
const orders = [];

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve Three.js ES modules locally (zero external CDN dependency)
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules/three')));

// Converted from booking.php
function handleBooking(req, res) {
  const name = (req.body?.name ?? '').toString().trim();
  const email = (req.body?.email ?? '').toString().trim();
  const datetime = (req.body?.datetime ?? '').toString().trim();
  const topic = (req.body?.topic ?? 'General Partnership').toString().trim();

  if (!name || !email || !datetime) {
    return res.status(400).json({
      ok: false,
      message: 'Please fill in your name, email, and preferred date/time.'
    });
  }

  const booking = {
    id: bookings.length + 1,
    name,
    email,
    datetime,
    topic,
    createdAt: new Date().toISOString()
  };
  bookings.push(booking);

  return res.status(200).json({
    ok: true,
    message: 'Thank you for booking! We will contact you shortly to confirm.',
    booking
  });
}

app.post('/booking.php', handleBooking);
app.post('/api/booking', handleBooking);

app.post('/api/contact', (req, res) => {
  const name = (req.body?.name ?? '').toString().trim();
  const email = (req.body?.email ?? '').toString().trim();
  const message = (req.body?.message ?? '').toString().trim();

  if (!name || !email || !message) {
    return res.status(400).json({
      ok: false,
      message: 'Please fill in all fields.'
    });
  }

  const contact = {
    id: contacts.length + 1,
    name,
    email,
    message,
    createdAt: new Date().toISOString()
  };
  contacts.push(contact);

  return res.status(200).json({
    ok: true,
    message: "Thank you for contacting Ramogi Innovations. We'll get back to you soon!",
    contact
  });
});

app.post('/api/orders', (req, res) => {
  const product = (req.body?.product ?? '').toString().trim();
  const organization = (req.body?.organization ?? '').toString().trim();
  const email = (req.body?.email ?? '').toString().trim();
  const quantity = Math.max(1, Number(req.body?.quantity) || 1);

  if (!product || !email) {
    return res.status(400).json({
      ok: false,
      message: 'Please specify a product and valid email address.'
    });
  }

  const order = {
    id: orders.length + 1,
    product,
    organization: organization || 'Independent Research Lab',
    email,
    quantity,
    createdAt: new Date().toISOString()
  };
  orders.push(order);

  return res.status(200).json({
    ok: true,
    message: `Request #${order.id} received for ${quantity}x ${product}. Our team will follow up via email.`,
    order
  });
});

// Serve static site from root
app.use(express.static(__dirname, {
  index: 'index.html'
}));

app.use((_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Ramogi Innovations server listening on http://${HOST}:${PORT}`);
});
