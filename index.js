const express = require("express");
const cors = require("cors");
require("dotenv").config();
const app = express();
const port = process.env.PORT || 5000;
app.use(cors());
app.use(express.json());
const { MongoClient, ServerApiVersion } = require('mongodb');


const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.cc1e1ph.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    await client.connect();
 db = client.db("studyCollab");
    const sessionsCollection = db.collection("sessions");
   const userCollection = db.collection("users")
// server.js or your routes file

app.patch("/updateRole/:email", async (req, res) => {
  const { email } = req.params;
  const { User } = req.body;

  console.log("Role Update Request for:", email, "to role:", User);

  try {
    const result = await userCollection.updateOne(
      { email: email },
      { $set: { role: User } }
    );

    if (result.modifiedCount > 0) {
      res.send({ message: "Role updated successfully", result });
    } else {
      res.send({ message: "No changes made or user not found", result });
    }
  } catch (error) {
    console.error("Role update failed:", error);
    res.status(500).send({ error: "Failed to update role" });
  }
});

   app.get("/users", async(req,res)=>{
    const result = await userCollection.find().toArray()
    res.send(result)
   })
   app.post("/users", async(req,res)=>{
    const usersData = req.body
    const result = await userCollection.insertOne(usersData)
    res.send(result)
   })
// GET sessions by tutorEmail (for MyStudySessions page)
app.get("/sessions", async (req, res) => {
  const userEmail = req.query.email;
  // console.log(tutorEmail)
  // const query =
  console.log(userEmail) 

  const all = await sessionsCollection.find().toArray();
  res.send(all);
});

// POST a new session (for resend request)
app.post("/sessions", async (req, res) => {
  const session = req.body;
  session.createdAt = new Date();
  const result = await sessionsCollection.insertOne(session);
  res.send(result);
});



    // GET route to get all study sessions
   
    // GET all sessions created by this tutor



  


    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);



app.get("/", (req, res) => {
  res.send("Study Collaboration Server is running ✅");
});

// Start server
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});