const express = require("express")
const {Pool} = require("pg")

const app = express()
const port = Number(process.env.PORT || 3000)
const databaseUrl = process.env.DATABASE_URL || "postgres://postgres:postgres@db:5432/postgres"
const pool = new Pool({connectionString: databaseUrl})

app.get("/health", async function (req, res) {
  try {
    await pool.query("SELECT 1")
    res.json({status: "ok"})
  } catch (error) {
    console.error("Database health check failed:", error.message)
    res.status(503).json({status: "unavailable"})
  }
})

app.get("/votes", async function (req, res) {
  try {
    const result = await pool.query(
      "SELECT vote, COUNT(id)::int AS count FROM votes GROUP BY vote",
    )
    const votes = {a: 0, b: 0}

    result.rows.forEach(function (row) {
      if (Object.prototype.hasOwnProperty.call(votes, row.vote)) {
        votes[row.vote] = row.count
      }
    })

    res.json(votes)
  } catch (error) {
    console.error("Error reading votes:", error.message)
    res.status(503).json({error: "Database unavailable"})
  }
})

const server = app.listen(port, function () {
  console.log(`API running on port ${server.address().port}`)
})

function shutdown() {
  server.close(function () {
    pool.end().then(function () {
      process.exit(0)
    })
  })
}

process.on("SIGTERM", shutdown)
process.on("SIGINT", shutdown)
