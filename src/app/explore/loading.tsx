export default function Loading() {
  return (
    <p className="page-shell py-10 text-sm text-muted-foreground" role="status">
      Loading the public record…
      <noscript>
        <a href="/explore/list">Browse the archive without JavaScript</a>
      </noscript>
    </p>
  );
}
