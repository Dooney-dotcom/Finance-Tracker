package app.financetracker.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;

import org.junit.jupiter.api.Test;

class BrandsTest {

	@Test
	void findsTheBrandAsAWholeWordAnywhere() {
		assertThat(Brands.match("Spesa Conad")).isEqualTo("conad");
		assertThat(Brands.match("Bolletta Fastweb")).isEqualTo("fastweb");
		assertThat(Brands.match("Rata iPhone")).isEqualTo("apple");
		assertThat(Brands.match("ATM - Azienda Trasporti Milanesi")).isEqualTo("atm");
		assertThat(Brands.match("Spesa in’s")).isEqualTo("ins");
		assertThat(Brands.match("McDonald’s")).isEqualTo("mcdonalds");
		assertThat(Brands.match("Pull&Bear")).isEqualTo("pullandbear");
		assertThat(Brands.match("Spliiit.com")).isEqualTo("spliiit");
		assertThat(Brands.match("Spesa Tigotà")).isEqualTo("tigota");
		assertThat(Brands.match("Zalando (Regalo)")).isEqualTo("zalando");
	}

	@Test
	void ignoresBrandsInsideOtherWords() {
		assertThat(Brands.match("Pamela bakery")).isNull();
		assertThat(Brands.match("Cooperativa sociale")).isNull();
		assertThat(Brands.match("Affitto")).isNull();
		assertThat(Brands.match(null)).isNull();
	}

	@Test
	void keysAndDomainsAreSafeToServe() {
		var keys = new HashSet<String>();
		for (var b : Brands.ALL) {
			assertThat(keys.add(b.key())).as("unique key %s", b.key()).isTrue();
			assertThat(b.key()).matches("[a-z]+");
			assertThat(b.domain()).matches("[a-z0-9.-]+\\.[a-z]+");
			if (b.icon() != null) assertThat(b.icon()).startsWith("https://");
		}
	}

	@Test
	void measuresLogoWidthSoBlurryOnesAreRefused() throws Exception {
		var img = new java.awt.image.BufferedImage(16, 16, java.awt.image.BufferedImage.TYPE_INT_ARGB);
		var out = new java.io.ByteArrayOutputStream();
		javax.imageio.ImageIO.write(img, "png", out);
		assertThat(LogosController.width(out.toByteArray())).isEqualTo(16);
		assertThat(LogosController.width("<html>".getBytes())).isZero();
	}
}
