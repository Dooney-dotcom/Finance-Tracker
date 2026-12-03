package app.financetracker.api;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Well-known merchants, recognised by a whole word or phrase anywhere in a record's description
 * ("Spesa Conad", "Bolletta Fastweb"). Only these are ever fetched for logos: from Google's favicon
 * service by domain, or from a pinned icon URL where that service only has a blurry one.
 */
final class Brands {

	record Brand(String key, String domain, String icon, List<String> words) {}

	static final List<Brand> ALL = List.of(
		b("airbnb", "airbnb.com", "airbnb"),
		b("aliexpress", "aliexpress.com", "aliexpress"),
		b("amazon", "amazon.it", "amazon", "amzn"),
		b("anthropic", "anthropic.com", "anthropic", "claude.ai"),
		pinned("apple", "apple.com", "https://www.apple.com/apple-touch-icon.png", "apple", "icloud", "iphone", "app store"),
		b("atm", "atm.it", "atm", "azienda trasporti milanesi"),
		b("autostrade", "autostrade.it", "autostrade", "telepass"),
		b("booking", "booking.com", "booking"),
		b("burgerking", "burgerking.it", "burger king"),
		b("carrefour", "carrefour.it", "carrefour"),
		b("conad", "conad.it", "conad"),
		b("coop", "coop.it", "coop", "ipercoop"),
		b("decathlon", "decathlon.it", "decathlon"),
		b("deliveroo", "deliveroo.it", "deliveroo"),
		b("disney", "disneyplus.com", "disney", "disney+", "disneyplus"),
		b("dm", "dm-drogeriemarkt.it", "dm", "dm drogerie"),
		b("easyjet", "easyjet.com", "easyjet"),
		b("efarma", "efarma.com", "efarma"),
		pinned("enel", "enel.it", "https://www.enel.it/apple-touch-icon.png", "enel"),
		b("eni", "eni.com", "eni", "enilive"),
		b("esselunga", "esselungaacasa.it", "esselunga"),
		b("famila", "famila.it", "famila"),
		b("fastweb", "fastweb.it", "fastweb"),
		b("feltrinelli", "lafeltrinelli.it", "feltrinelli", "lafeltrinelli"),
		b("flixbus", "flixbus.it", "flixbus"),
		b("glovo", "glovoapp.com", "glovo"),
		b("google", "google.com", "google"),
		b("grandvision", "grandvision.it", "grandvision"),
		b("hm", "hm.com", "h&m", "h & m"),
		pinned("ikea", "ikea.it", "https://icon.horse/icon/ikea.com", "ikea"),
		b("iliad", "iliad.it", "iliad"),
		b("ins", "insmercato.it", "in's", "ins mercato"),
		b("italo", "italotreno.com", "italo", "italotreno", "italo treno"),
		b("justeat", "justeat.it", "just eat", "justeat"),
		b("kiko", "kiko.it", "kiko"),
		pinned("lidl", "lidl.it", "https://www.lidl.it/apple-touch-icon.png", "lidl"),
		b("mcdonalds", "mcdonalds.it", "mcdonald's", "mcdonalds", "mc donald's"),
		b("mcfit", "mcfit.com", "mcfit"),
		b("mediaworld", "mediaworld.it", "mediaworld"),
		b("mirabilandia", "mirabilandia.it", "mirabilandia"),
		b("netflix", "netflix.com", "netflix"),
		b("nintendo", "nintendo.com", "nintendo"),
		b("nowtv", "nowtv.it", "now tv", "nowtv"),
		b("pam", "pampanorama.it", "pam", "pam panorama"),
		b("paypal", "paypal.com", "paypal"),
		b("primark", "primark.com", "primark"),
		b("pullandbear", "pullandbear.com", "pull&bear", "pull & bear", "pull and bear"),
		b("puma", "puma.com", "puma"),
		b("ridemovi", "ridemovi.com", "ridemovi"),
		pinned("rituals", "rituals.com", "https://www.rituals.com/apple-touch-icon.png", "rituals"),
		b("ryanair", "ryanair.com", "ryanair"),
		b("sephora", "sephora.com", "sephora"),
		b("spliiit", "spliiit.com", "spliiit"),
		pinned("spotify", "spotify.com", "https://icon.horse/icon/spotify.com", "spotify"),
		b("starbucks", "starbucks.com", "starbucks"),
		b("terranova", "terranovastyle.com", "terranova"),
		b("tigota", "tigota.it", "tigotà", "tigota"),
		b("tim", "tim.it", "tim"),
		b("toogoodtogo", "toogoodtogo.com", "too good to go", "toogoodtogo"),
		b("trenitalia", "trenitalia.com", "trenitalia", "frecciarossa"),
		b("uber", "uber.com", "uber", "uber eats"),
		b("unicredit", "unicredit.it", "unicredit"),
		b("unieuro", "unieuro.it", "unieuro"),
		b("uniqlo", "uniqlo.com", "uniqlo"),
		b("vodafone", "vodafone.it", "vodafone"),
		b("windtre", "windtre.it", "windtre", "wind tre"),
		b("youtube", "youtube.com", "youtube"),
		b("zalando", "zalando.it", "zalando"),
		b("zara", "zara.com", "zara"));

	private static final Pattern SEPARATORS = Pattern.compile("[^\\p{L}\\p{N}'&+]+");
	private static final Map<String, Brand> BY_KEY = ALL.stream().collect(Collectors.toMap(Brand::key, Function.identity()));
	/** Longest phrase first, so "pam panorama" beats "pam" and "uber eats" beats "uber". */
	private static final List<Map.Entry<String, Brand>> WORDS = ALL.stream()
		.flatMap(br -> br.words().stream().map(w -> Map.entry(" " + normalize(w) + " ", br)))
		.sorted(Comparator.comparingInt((Map.Entry<String, Brand> e) -> e.getKey().length()).reversed())
		.toList();

	private Brands() {}

	/** The brand key for a description, or null. */
	static String match(String description) {
		if (description == null) return null;
		String padded = " " + normalize(description) + " ";
		for (var e : WORDS) if (padded.contains(e.getKey())) return e.getValue().key();
		return null;
	}

	static Brand byKey(String key) {
		return BY_KEY.get(key);
	}

	/** Lowercase, typographic apostrophes made plain, everything but letters, digits, ' & + becomes one space. */
	static String normalize(String s) {
		return SEPARATORS.matcher(s.toLowerCase(Locale.ROOT).replace('’', '\'')).replaceAll(" ").trim();
	}

	private static Brand b(String key, String domain, String... words) {
		return new Brand(key, domain, null, List.of(words));
	}

	/** Checked by hand: the favicon service only has 16–64px for these, the pinned icon is 96px or more. */
	private static Brand pinned(String key, String domain, String icon, String... words) {
		return new Brand(key, domain, icon, List.of(words));
	}
}
