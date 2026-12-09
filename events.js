

const clients = new Map(); // userId -> Set<res>

function subscribe(userId, res) {
    if (!clients.has(userId)) clients.set(userId, new Set());
    clients.get(userId).add(res);
}

function unsubscribe(userId, res) {
    const set = clients.get(userId);
    if (!set) return;
    set.delete(res);
    if (set.size === 0) clients.delete(userId);
}

function send(res, event, data) {
    try {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch (err) {
       
    }
}


function notifyUser(userId, payload = {}) {
    if (userId == null) return;
    const set = clients.get(userId);
    if (set) set.forEach(res => send(res, 'change', payload));
}

module.exports = { subscribe, unsubscribe, notifyUser };
