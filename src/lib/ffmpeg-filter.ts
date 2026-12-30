/**
 * Escape a value for use as an option inside an ffmpeg filtergraph.
 *
 * Two parsers read the string one after the other: the filtergraph parser, then
 * the option parser of the filter. Quoting for only one of them lets an
 * apostrophe end the value early, so "It's 5:30" was drawn as "30" and the rest
 * of a text could set other filter options. Leading and trailing whitespace is
 * escaped too because both parsers trim it.
 *
 * Use the result without quotes around it: `text=${filterValue(text)}`.
 */
export function filterValue(value: string): string {
  return value
    .replace(/[\\':]|^\s|\s$/g, '\\$&')
    .replace(/[\\'[\],;]|^\s|\s$/g, '\\$&');
}

/** The drawtext options for a literal text. `expansion=none` keeps % and \ as they are. */
export function drawtextText(text: string): string {
  return `expansion=none:text=${filterValue(text)}`;
}
