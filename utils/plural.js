
function plural(n, forms) {
    const abs = Math.abs(n) % 100;
    const last = abs % 10;
    if (abs > 10 && abs < 20) return forms[2];
    if (last > 1 && last < 5) return forms[1];
    if (last === 1) return forms[0];
    return forms[2];
}


function statLabels(stats) {
    return {
        items: plural(stats.items, ['запись', 'записи', 'записей']),
        categories: plural(stats.categories, ['категория', 'категории', 'категорий']),
        empty_categories: plural(stats.empty_categories, ['пустая категория', 'пустые категории', 'пустых категорий']),
    };
}

module.exports = { plural, statLabels };
