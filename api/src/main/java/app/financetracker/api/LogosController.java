package app.financetracker.api;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import javax.imageio.ImageIO;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Brand logos, fetched once per instance (Google's favicon service or a pinned icon) and served from our own origin,
 * so the browser never tells a third party which shops the user goes to. Public: an &lt;img&gt; can't send
 * a bearer token, and only the fixed brands in {@link Brands} are served, never a caller-chosen URL.
 */
@RestController
@RequestMapping("/api/logos")
class LogosController {

	private record Logo(byte[] body, String type) {}
	private static final Logo MISSING = new Logo(new byte[0], "");
	private static final int MAX_BYTES = 256 * 1024;
	/** Tiles are 30px, 60 device pixels on a retina screen: anything smaller looks blurry, so the category icon wins. */
	private static final int MIN_WIDTH = 48;

	// ponytail: per-instance memory cache (~70 small PNGs); browsers keep them a week on top.
	private final Map<String, Logo> cache = new ConcurrentHashMap<>();
	private final HttpClient http = HttpClient.newBuilder()
		.connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NORMAL).build();

	@GetMapping("/{key}")
	ResponseEntity<byte[]> logo(@PathVariable String key) {
		Brands.Brand brand = Brands.byKey(key);
		if (brand == null) return ResponseEntity.notFound().build();
		Logo logo = cache.get(key);
		if (logo == null) {
			logo = fetch(brand.icon() != null ? brand.icon() : "https://www.google.com/s2/favicons?sz=128&domain=" + brand.domain());
			cache.put(key, logo);
		}
		if (logo == MISSING) return ResponseEntity.notFound().cacheControl(CacheControl.maxAge(Duration.ofHours(1))).build();
		return ResponseEntity.ok()
			.contentType(MediaType.parseMediaType(logo.type()))
			.cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic())
			.header("X-Content-Type-Options", "nosniff")
			.body(logo.body());
	}

	private Logo fetch(String url) {
		try {
			var req = HttpRequest.newBuilder(URI.create(url))
				.header("User-Agent", "Mozilla/5.0 (compatible; FinanceTracker/1.0)")
				.timeout(Duration.ofSeconds(5)).GET().build();
			var res = http.send(req, HttpResponse.BodyHandlers.ofByteArray());
			String type = res.headers().firstValue("Content-Type").orElse("");
			// A 404 here is Google's grey globe placeholder: better to show the category icon.
			if (res.statusCode() != 200 || !(type.startsWith("image/png") || type.startsWith("image/jpeg"))
				|| res.body().length == 0 || res.body().length > MAX_BYTES || width(res.body()) < MIN_WIDTH) return MISSING;
			return new Logo(res.body(), type.startsWith("image/png") ? "image/png" : "image/jpeg");
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			return MISSING;
		} catch (Exception e) {
			return MISSING;
		}
	}

	/** Pixel width, or 0 when the bytes don't decode as an image. */
	static int width(byte[] image) {
		try {
			var img = ImageIO.read(new ByteArrayInputStream(image));
			return img == null ? 0 : img.getWidth();
		} catch (Exception e) {
			return 0;
		}
	}
}
