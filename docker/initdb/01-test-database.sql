-- Separate database for the automated tests, so they never touch real data
CREATE DATABASE IF NOT EXISTS travis_test;
GRANT ALL PRIVILEGES ON travis_test.* TO 'travis'@'%';
