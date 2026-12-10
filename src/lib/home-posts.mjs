/**
 * The posts under "Latest articles" on the homepage: the large one first, then the
 * rows beside it.
 *
 * Newest first, so a post that has just been published takes the large spot without
 * anyone touching the homepage. Two switches in a post's front matter change that:
 * `home.featured` holds the large spot for it, and `home.hide` leaves it out. With
 * several featured, the newest of them wins.
 *
 * @template {{ data: { pubDate: Date, home: { featured: boolean, hide: boolean } } }} Post
 * @param {readonly Post[]} posts Published posts, in any order.
 * @param {number} [count] How many the section holds.
 * @returns {Post[]}
 */
export function homePosts(posts, count = 4) {
  const shown = posts
    .filter((post) => !post.data.home.hide)
    .sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
  const lead = shown.find((post) => post.data.home.featured) ?? shown[0];

  return lead ? [lead, ...shown.filter((post) => post !== lead)].slice(0, count) : [];
}
