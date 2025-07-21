const express = require("express");
const cors = require("cors");
require("dotenv").config();
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.cc1e1ph.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

let db, sessionsCollection, userCollection;

async function run() {
  try {
    await client.connect();
    db = client.db("studyCollab");
    sessionsCollection = db.collection("sessions");
    userCollection = db.collection("users");
   materialCollection = db.collection("sessionMaterials");
    reviewsCollection = db.collection("reviews");


    // ------------- USER ROUTES -------------

    // Get all users
    app.get("/users", async (req, res) => {
      const users = await userCollection.find().toArray();
      res.send(users);
    });

    // Add a new user
    app.post("/users", async (req, res) => {
      const user = req.body;
      const result = await userCollection.insertOne(user);
      res.send(result);
    });

    // Update user role by email
    app.patch("/updateRole/:email", async (req, res) => {
      const { email } = req.params;
      const { User } = req.body; // new role

      const result = await userCollection.updateOne(
        { email },
        { $set: { role: User } }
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


    // Health check route
    app.get("/", (req, res) => {
      res.send("✅ Study Collaboration Server is running.");
    });

    await client.db("admin").command({ ping: 1 });
    console.log("✅ MongoDB Connected");
  } finally {
    // connection kept alive
  }
}

run().catch(console.dir);

app.listen(port, () => {
  console.log(`🚀 Server is running on port ${port}`);
});
