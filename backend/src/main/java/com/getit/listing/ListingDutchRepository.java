package com.getit.listing;

import org.springframework.data.jpa.repository.JpaRepository;

/**
 * {@code listing_dutch} 저장소. 기본키가 {@code listing.id}와 같으므로 식별자로 바로 찾는다.
 */
public interface ListingDutchRepository extends JpaRepository<ListingDutch, Long> {
}
