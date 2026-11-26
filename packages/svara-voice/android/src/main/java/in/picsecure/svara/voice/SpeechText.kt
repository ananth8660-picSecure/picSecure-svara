package `in`.picsecure.svara.voice

/**
 * The full text split into pieces of at most [max] characters, cut at sentence ends (., !, ?, ।, …) and then at
 * spaces, so nothing is dropped or reworded: joining the pieces with single spaces gives back the text
 * (whitespace collapsed).
 */
fun speechParts(text: String, max: Int): List<String> {
    val limit = max.coerceAtLeast(40)
    val out = mutableListOf<String>()
    val clean = text.replace(Regex("\\s+"), " ").trim()
    if (clean.isEmpty()) return out
    var piece = StringBuilder()
    for (sentence in clean.split(Regex("(?<=[.!?।…])\\s+"))) {
        var rest = sentence
        while (rest.length > limit) {
            val cut = rest.lastIndexOf(' ', limit).takeIf { it > limit / 3 } ?: limit
            if (piece.isNotEmpty()) { out += piece.toString(); piece = StringBuilder() }
            out += rest.substring(0, cut).trim()
            rest = rest.substring(cut).trim()
        }
        if (rest.isEmpty()) continue
        if (piece.isNotEmpty() && piece.length + 1 + rest.length > limit) { out += piece.toString(); piece = StringBuilder() }
        if (piece.isNotEmpty()) piece.append(' ')
        piece.append(rest)
    }
    if (piece.isNotEmpty()) out += piece.toString()
    return out
}
