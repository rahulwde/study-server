const express = require("express");
const cors = require("cors");
require("dotenv").config();
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");

const app = express();
const port = process.env.PORT || 5000;
const Stripe = require("stripe"); 
app.use(cors());
app.use(express.json());
const admin = require("firebase-admin");


const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.cc1e1ph.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;
const stripe = Stripe(process.env.STRIPE_SECRET_KEY);

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});


const serviceAccount = require("./tutor-auth.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});


let db, sessionsCollection, userCollection,reviewsCollection,paymentCollection,bookedSessionsCollection,noteCollection;

async function run() {
  try {
    await client.connect();
    db = client.db("studyCollab");
    sessionsCollection = db.collection("sessions");
    userCollection = db.collection("users");
   materialCollection = db.collection("sessionMaterials");
    reviewsCollection = db.collection("reviews");
      paymentCollection = db.collection("payments");
    bookedSessionsCollection = db.collection("bookedSession")
    noteCollection = db.collection("notes")
    // ------------- USER ROUTES -------------
    // middleware
const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized - No token provided" });
  }

  const idToken = authHeader.split(" ")[1];

  try {
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    req.user = decodedToken; // token এর decoded data (uid, email, etc.)
    next();
  } catch (error) {
    return res.status(401).json({ message: "Unauthorized - Invalid token" });
  }
};
const verifyAdmin = async (req, res, next) => {
  const email = req.user?.email;

  if (!email) {
    return res.status(401).send({ message: "Unauthorized - No email" });
  }

  const user = await userCollection.findOne({ email });

  if (!user || user.role !== "admin") {
    return res.status(403).send({ message: "Forbidden - Admins only" });
  }

  next();
};

    // Get all users
   // GET: Get role by email
app.get("/users/role/:email",verifyToken,  async (req, res) => {
  const email = req.params.email;
  const user = await userCollection.findOne({ email: email });

  if (user) {
    res.send({ role: user.role });
  } else {
    res.status(404).send({ message: "User not found" });
  }
});

app.get("/users",verifyToken,verifyAdmin, async (req, res) => {
  const users = await userCollection.find().toArray();
  res.send(users);
});
app.delete("/users/:id", async (req, res) => {
  const { id } = req.params;
  const result = await userCollection.deleteOne({ _id: new ObjectId(id) });
  res.send(result);
});

    // Add a new user
   app.post("/users", async (req, res) => {
  const user = req.body;
  const existingUser = await userCollection.findOne({ email: user.email });

  if (existingUser) {
    return res.send({ message: "User already exists", inserted: false });
  }

  const result = await userCollection.insertOne(user);
  res.send({ inserted: true, result });
});

    // Update user role by email
    app.patch("/updateRole/:email",verifyToken, async (req, res) => {
      const email = req.params.email;
      const { role } = req.body;

      if (!role || !["student", "tutor", "admin"].includes(role)) {
        return res.status(400).send({ message: "Invalid role" });
      }

      const result = await userCollection.updateOne(
        { email },
        { $set: { role } }
      );

      res.send(result);
    });
    
  
    // ------------- STUDY SESSION ROUTES -------------
    app.get("/sessions/approved", async (req, res) => {
  try {
    const sessions = await sessionsCollection.find({ status: "approved" }).toArray();
    res.send(sessions);
  } catch (error) {
    res.status(500).send({ message: "Failed to fetch approved sessions" });
  }
});
app.get("/sessions/:id", async (req, res) => {
  const id = req.params.id;
  const session = await sessionsCollection.findOne({ _id: new ObjectId(id) });
  res.send(session);
});
// POST review
app.post("/reviews", async (req, res) => {
  try {
    const review = req.body;

    // Optional: prevent duplicate reviews by same user on same session
    const alreadyReviewed = await reviewsCollection.findOne({
      sessionId: review.sessionId,
      reviewerEmail: review.reviewerEmail,
    });
    if (alreadyReviewed) {
      return res.status(400).send({ message: "You already submitted a review." });
    }

    const result = await reviewsCollection.insertOne(review);
    res.send(result);
  } catch (error) {
    console.error("Error inserting review:", error);
    res.status(500).send({ message: "Failed to submit review", error });
  }
});
// avaiable session 

app.get("/sessions/featured", async (req, res) => {
      try {
        const sessions = await sessionsCollection
          .find({ status: "approved" })
          .sort({ createdAt: -1 })
          .limit(6)
          .toArray();
        res.send(sessions);
      } catch (error) {
        console.error("Failed to fetch featured sessions:", error);
        res.status(500).send({ message: "Internal Server Error" });
      }
    });
// GET reviews by sessionId
app.get("/reviews", async (req, res) => {
  const sessionId = req.query.sessionId;
  try {
    const reviews = await reviewsCollection
      .find({ sessionId })
      .sort({ createdAt: -1 })
      .toArray();
    res.send(reviews);
  } catch (error) {
    res.status(500).send({ message: "Failed to fetch reviews", error });
  }
});


// server.js or your routes file
app.get("/sessions/:id", async (req, res) => {
  const id = req.params.id;
  const session = await sessionsCollection.findOne({ _id: new ObjectId(id) });
  if (!session) {
    return res.status(404).send({ message: "Session not found" });
  }
  res.send(session);
});

    // Tutor: Get sessions by tutor email
    app.get("/sessions", async (req, res) => {
      const { email } = req.query;
      if (!email) return res.status(400).send({ message: "Email required" });

      const sessions = await sessionsCollection.find({ tutorEmail: email }).toArray();
      res.send(sessions);
    });

    // Tutor: Create new study session (status default pending)
    app.post("/sessions", async (req, res) => {
      const session = req.body;
      session.status = "pending";
      session.createdAt = new Date();
      const result = await sessionsCollection.insertOne(session);
      res.send(result);
    });

    // Admin: Get all sessions
    app.get("/admin/sessions", async (req, res) => {
      const sessions = await sessionsCollection.find().toArray();
      res.send(sessions);
    });

    // Admin: Approve a session
    app.patch("/admin/sessions/approve/:id", async (req, res) => {
      const { id } = req.params;
      const { isPaid, amount } = req.body; // isPaid: "free" or "paid"
      const fee = isPaid === "paid" ? parseFloat(amount) : 0;

      const result = await sessionsCollection.updateOne(
        { _id: new ObjectId(id), status: "pending" },
        { $set: { status: "approved", isPaid, session_fee: fee } }
      );

      if (result.modifiedCount === 0) {
        return res.status(404).send({ message: "Pending session not found or already approved" });
      }
      res.send({ message: "Session approved" });
    });

    // Admin: Reject (DELETE) a pending session permanently
    app.delete("/admin/sessions/reject/:id", async (req, res) => {
      const { id } = req.params;
      const result = await sessionsCollection.deleteOne({ _id: new ObjectId(id), status: "pending" });

      if (result.deletedCount === 0) {
        return res.status(404).send({ message: "Pending session not found" });
      }
      res.send({ message: "Session rejected and deleted" });
    });

    // Admin: Update approved session data
    app.patch("/admin/sessions/update/:id", async (req, res) => {
      const { id } = req.params;
      const updateData = req.body;

      const result = await sessionsCollection.updateOne(
        { _id: new ObjectId(id), status: "approved" },
        { $set: updateData }
      );

      if (result.modifiedCount === 0) {
        return res.status(404).send({ message: "Approved session not found or no changes" });
      }
      res.send({ message: "Session updated" });
    });

    // Admin: Delete any session by id (approved or others)
    app.delete("/admin/sessions/:id", async (req, res) => {
      const { id } = req.params;

      const result = await sessionsCollection.deleteOne({ _id: new ObjectId(id) });
      if (result.deletedCount === 0) {
        return res.status(404).send({ message: "Session not found" });
      }
      res.send({ message: "Session deleted" });
    });
// ========== Upload Material ==========
// POST: Upload new material
app.post("/materials", async (req, res) => {
  const material = req.body;
  material.uploadedAt = new Date();
  const result = await materialCollection.insertOne(material);
  res.send(result);
});

// GET: All materials by tutor email (optional filter by sessionId)
app.get("/materials", async (req, res) => {
  const { email, sessionId } = req.query;

  let query = {};
  if (email) query.tutorEmail = email;
  if (sessionId) query.sessionId = sessionId;

  const materials = await materialCollection.find(query).toArray();
  res.send(materials);
});

// DELETE: Delete a material by id
app.delete("/materials/:id", async (req, res) => {
  const { id } = req.params;
  const result = await materialCollection.deleteOne({ _id: new ObjectId(id) });

  if (result.deletedCount === 0) {
    return res.status(404).send({ message: "Material not found" });
  }
  res.send({ message: "Material deleted successfully" });
});
app.patch("/materials/:id", async (req, res) => {
  const id = req.params.id;
  const { title, link, image } = req.body;

  const result = await materialCollection.updateOne(
    { _id: new ObjectId(id) },
    { $set: { title, link, image } }
  );

  if (result.modifiedCount > 0) {
    res.send({ message: "Updated successfully" });
  } else {
    res.status(400).send({ message: "Update failed" });
  }
});
app.get("/all-materials", async (req, res) => {
  const { sessionId } = req.query;
  const query = sessionId ? { sessionId } : {};
  const materials = await materialCollection.find(query).toArray();
  res.send(materials);
});

// payment
app.post('/create-payment-intent',verifyToken, async (req, res) => {
  const { amountCents } = req.body;

  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount:  amountCents, // amount in cents (i.e. ৳100 = 10000)
      currency: 'usd',      // or 'bdt' if supported in your country
      payment_method_types: ['card'],
    });

    res.send({
      clientSecret: paymentIntent.client_secret,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
    app.post("/payments",verifyToken, async (req, res) => {
      const payment = req.body;
      const result = await paymentCollection.insertOne(payment);
      res.send(result);
    });
// DELETE booked session by ID
app.delete("/bookedSessions/:id",verifyToken, async (req, res) => {
  const id = req.params.id;
  const result = await bookedSessionsCollection.deleteOne({ _id: new ObjectId(id) });
  res.send(result);
});

    // Optional: View all payments
    app.get("/payments",verifyToken, async (req, res) => {
      const payments = await paymentCollection.find().toArray();
      res.send(payments);
    });
    app.post('/bookedSessions', async (req, res) => {
  const bookedSession = req.body;
  const result = await bookedSessionsCollection.insertOne(bookedSession);
  res.send(result);
});
// GET all booked sessions for a user by email
app.get('/bookedSessions',verifyToken, async (req, res) => {
  const email = req.query.email;
  if (!email) return res.status(400).send({ message: 'Email is required' });

  try {
    const result = await bookedSessionsCollection
      .find({ studentEmail: email })
      .toArray();
     res.send(result);
  } catch (error) {
    console.error("Error fetching booked sessions:", error);
    res.status(500).send({ message: "Server error" });
  }
});

// Get single booked session by ID
app.get('/bookedSessions/:id',verifyToken, async (req, res) => {
  const id = req.params.id;
  const result = await bookedSessionsCollection.findOne({ _id: new ObjectId(id) });
  res.send(result);
});
app.get("/notes",verifyToken, async (req, res) => {
  const email = req.query.email;
  const result = await db.collection("notes").find({ email }).toArray();
  res.send(result);
});
app.delete("/notes/:id",verifyToken, async (req, res) => {
  const id = req.params.id;
  const result = await db.collection("notes").deleteOne({ _id: new ObjectId(id) });
  res.send(result);
});
app.patch("/notes/:id",verifyToken, async (req, res) => {
  const id = req.params.id;
  const { title, description } = req.body;

  const result = await db.collection("notes").updateOne(
    { _id: new ObjectId(id) },
    {
      $set: {
        title,
        description,
        updatedAt: new Date(),
      },
    }
  );

  res.send(result);
});

app.post("/notes", async (req, res) => {
  const note = req.body;
  const result = await noteCollection.insertOne(note);
  res.send(result);
});

  } finally {
    // Do not close client to allow persistent connection
  }
}
// POST /notes




run().catch(console.dir);

app.listen(port, () => {
  console.log(`🚀 Server is running on port ${port}`);
});
