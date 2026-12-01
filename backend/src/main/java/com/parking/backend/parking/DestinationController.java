package com.parking.backend.parking;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class DestinationController {
    public record Name(String text) {}
    public record Location(double latitude, double longitude) {}
    public record Place(Name displayName, String formattedAddress, String googleMapsUri, Location location) {}
    public record Results(List<Place> places) {}

    private final RestClient google;
    private final String key;

    public DestinationController(@Value("${GOOGLE_PLACES_API_KEY:}") String key) {
        this.key = key;
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(3));
        factory.setReadTimeout(Duration.ofSeconds(6));
        google = RestClient.builder().requestFactory(factory).baseUrl("https://places.googleapis.com").build();
    }

    @GetMapping("/api/parking/destinations")
    public List<Place> search(@RequestParam String query) {
        String term = query.strip();
        if (term.length() < 2 || term.length() > 160)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a destination of 2 to 160 characters");
        if (key.isBlank())
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Google Places is not configured");
        try {
            Results result = google.post().uri("/v1/places:searchText")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Goog-Api-Key", key)
                    .header("X-Goog-FieldMask", "places.displayName,places.formattedAddress,places.googleMapsUri,places.location")
                    .body(Map.of("textQuery", term, "regionCode", "IN", "pageSize", 5))
                    .retrieve().body(Results.class);
            return result == null || result.places() == null ? List.of() : result.places();
        } catch (RestClientException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Google Places is unavailable");
        }
    }
}
