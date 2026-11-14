let express = require("express"),
  path = require("path"),
  cookieParser = require("cookie-parser"),
  bodyParser = require("body-parser"),
  methodOverride = require("method-override"),
  app = express(),
  server = require("http").Server(app),
  io = require("socket.io")(server)

// WebSocket uniquement : le polling HTTP exige des sessions collantes des que
// plusieurs replicas tournent derriere le routing mesh de Swarm.
io.set("transports", ["websocket"])

const port = Number(process.env.PORT || 8888)
const apiUrl = process.env.API_URL || "http://api:3000"

io.sockets.on("connection", function (socket) {
  socket.emit("message", {text: "Welcome!"})

  socket.on("subscribe", function (data) {
    socket.join(data.channel)
  })
})

async function getVotes() {
  try {
    const response = await fetch(`${apiUrl}/votes`)
    if (!response.ok) {
      throw new Error(`API responded with ${response.status}`)
    }
    io.sockets.emit("scores", JSON.stringify(await response.json()))
  } catch (error) {
    console.error("Error fetching votes from API:", error.message)
  } finally {
    setTimeout(getVotes, 1000)
  }
}

getVotes()

app.use(cookieParser())
app.use(bodyParser())
app.use(methodOverride("X-HTTP-Method-Override"))
app.use(function (req, res, next) {
  res.header("Access-Control-Allow-Origin", "*")
  res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept")
  res.header("Access-Control-Allow-Methods", "PUT, GET, POST, DELETE, OPTIONS")
  next()
})

app.use(express.static(__dirname + "/views"))

app.get("/healthz", function (req, res) {
  res.json({status: "ok"})
})

app.get("/", function (req, res) {
  res.sendFile(path.resolve(__dirname + "/views/index.html"))
})

server.listen(port, function () {
  const port = server.address().port
  console.log("App running on port " + port)
})
