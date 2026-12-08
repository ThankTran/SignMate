package com.signmate.service;

import java.io.IOException;
import java.net.HttpURLConnection;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.time.Duration;
import java.util.LinkedHashSet;
import java.util.Set;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.client.SimpleClientHttpRequestFactory;

public final class AiServiceHttp {
    private static final Logger LOG = LoggerFactory.getLogger(AiServiceHttp.class);

    private AiServiceHttp() {}

    public static SimpleClientHttpRequestFactory requestFactory(Duration connectTimeout, Duration readTimeout) {
        var factory = new SimpleClientHttpRequestFactory() {
            @Override
            protected void prepareConnection(HttpURLConnection connection, String method) throws IOException {
                super.prepareConnection(connection, method);
                if (connection instanceof HttpsURLConnection https) {
                    https.setSSLSocketFactory(PlatformTrust.SOCKET_FACTORY);
                }
            }
        };
        factory.setConnectTimeout(connectTimeout);
        factory.setReadTimeout(readTimeout);
        return factory;
    }

    private static final class PlatformTrust {
        private static final SSLSocketFactory SOCKET_FACTORY = create();

        private static SSLSocketFactory create() {
            try {
                var trust = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
                trust.init((KeyStore) null);
                Set<X509Certificate> roots = new LinkedHashSet<>();
                for (var manager : trust.getTrustManagers()) {
                    if (manager instanceof X509TrustManager x509) {
                        roots.addAll(java.util.List.of(x509.getAcceptedIssuers()));
                    }
                }
                int defaultCount = roots.size();
                var reader = CertificateFactory.getInstance("X.509");
                Set<Path> bundles = new LinkedHashSet<>();
                for (String variable : java.util.List.of("SSL_CERT_FILE", "NODE_EXTRA_CA_CERTS", "CURL_CA_BUNDLE")) {
                    String file = System.getenv(variable);
                    if (file != null && !file.isBlank()) {
                        bundles.add(Path.of(file));
                    }
                }
                bundles.add(Path.of("/etc/ssl/certs/ca-certificates.crt"));
                bundles.add(Path.of("/etc/pki/ca-trust/source/anchors/vercel-proxy-ca.pem"));
                for (Path bundle : bundles) {
                    if (!Files.isRegularFile(bundle)) {
                        continue;
                    }
                    try (var input = Files.newInputStream(bundle)) {
                        for (Certificate certificate : reader.generateCertificates(input)) {
                            if (certificate instanceof X509Certificate ca && ca.getBasicConstraints() >= 0) {
                                roots.add(ca);
                            }
                        }
                    } catch (IOException | GeneralSecurityException error) {
                        LOG.warn("Could not load a platform CA bundle for AI services: {}", error.getClass().getSimpleName());
                    }
                }
                LOG.info("AI service TLS loaded {} additional platform CA certificates", roots.size() - defaultCount);
                if (roots.size() == defaultCount) {
                    return HttpsURLConnection.getDefaultSSLSocketFactory();
                }
                var keyStore = KeyStore.getInstance(KeyStore.getDefaultType());
                keyStore.load(null, null);
                int index = 0;
                for (X509Certificate root : roots) {
                    keyStore.setCertificateEntry("ai-ca-" + index++, root);
                }
                trust.init(keyStore);
                var tls = SSLContext.getInstance("TLS");
                tls.init(null, trust.getTrustManagers(), null);
                return tls.getSocketFactory();
            } catch (IOException | GeneralSecurityException error) {
                throw new IllegalStateException("Could not initialize trust for AI services", error);
            }
        }
    }
}
