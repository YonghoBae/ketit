CREATE TABLE performance_seat_zone (
    id BIGINT NOT NULL AUTO_INCREMENT,
    performance_id BIGINT NOT NULL,
    name VARCHAR(30) NOT NULL,
    display_order INT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_performance_seat_zone_name UNIQUE (performance_id, name),
    CONSTRAINT fk_performance_seat_zone_performance
        FOREIGN KEY (performance_id) REFERENCES performance(id) ON DELETE CASCADE
);
