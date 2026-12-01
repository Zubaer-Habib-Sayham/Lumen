-- TVmaze summaries were stored with HTML entities (&amp; &#39; ...). Decode the common ones in place.
UPDATE metadata SET overview =
  replace(replace(replace(replace(replace(replace(replace(overview,
    '&amp;', '&'), '&#39;', ''''), '&quot;', '"'), '&lt;', '<'), '&gt;', '>'), '&nbsp;', ' '), '&apos;', '''')
WHERE overview LIKE '%&%;%';
