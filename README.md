# ValidEmail MCP server

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-reftechsoftware-validemail-mcp-6cdeb342/badge.svg)](https://www.tensorblock.co/mcp/servers/github-reftechsoftware-validemail-mcp-6cdeb342)

The official [MCP](https://modelcontextprotocol.io) server for [ValidEmail](https://validemail.net). It lets your AI assistant check whether an email address can receive mail, without sending an email to it.

Ask things like:

- "Can someone@example.com receive mail?"
- "Check the email addresses in this contact form export."
- "How many ValidEmail credits do I have left?"

## Tools

| Tool | What it does | Cost |
|---|---|---|
| `verify_email` | Checks one email address | 1 credit |
| `get_credit_balance` | Reads the credits left | Free |

Some mail servers do not answer at once. The assistant is then told how long to wait before it asks again; that does not use another credit. An unfinished check, a rate limit or an outage is never reported as a bad address.

## Set up

You need [Node.js](https://nodejs.org) 22.12 or newer and an API key. Create an account at [validemail.net](https://validemail.net) and copy the key from the dashboard. New accounts get 10 free credits.

Claude Desktop, Cursor and most other apps use this in their MCP settings file:

```json
{
  "mcpServers": {
    "validemail": {
      "command": "npx",
      "args": ["-y", "@validemail/mcp"],
      "env": { "VALIDEMAIL_API_KEY": "YOUR_API_KEY" }
    }
  }
}
```

VS Code uses `servers` in place of `mcpServers`.

Claude Code:

```bash
claude mcp add validemail --env VALIDEMAIL_API_KEY=YOUR_API_KEY -- npx -y @validemail/mcp
```

## Good to know

- Every address costs a credit, so for a long list use the [bulk upload or bulk API](https://validemail.net/Docs/api-bulk).
- The server runs on your computer. The addresses go to ValidEmail to be checked, and your assistant sees the results.
- `verify_email` is marked as an action, not as read-only, so your app can ask you before it spends a credit.
- Check only addresses of people who gave them to you.

## Support

info@validemail.net

## License

MIT
