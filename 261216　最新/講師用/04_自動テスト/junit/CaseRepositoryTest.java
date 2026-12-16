package jp.co.trainocate.eims;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.test.context.ActiveProfiles;

import jp.co.trainocate.eims.entity.Department;
import jp.co.trainocate.eims.entity.Employee;
import jp.co.trainocate.eims.repository.DepartmentRepository;
import jp.co.trainocate.eims.repository.EmployeeRepository;

// T0006 の4件。実行用スクリプトが用意した一時MySQLで実行し、各テスト後にロールバックする。
@DataJpaTest
@ActiveProfiles("test")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class CaseRepositoryTest {
    @Autowired EmployeeRepository employees;
    @Autowired DepartmentRepository departments;
    Employee yamada, nakata, suzuki;

    @BeforeEach
    void prepare() {
        employees.deleteAll();
        departments.deleteAll();
        Department personnel = departments.save(new Department(110, "人事部"));
        Department accounts = departments.save(new Department(120, "経理部"));
        yamada = employees.save(new Employee(null, "山田", "陽翔", "ヤマダ", "ヒナタ", "password", 1, personnel));
        nakata = employees.save(new Employee(null, "中田", "結衣", "ナカタ", "ユイ", "password", 2, accounts));
        suzuki = employees.save(new Employee(null, "鈴木", "大翔", "スズキ", "ヒロト", "password", 1, personnel));
    }

    @Test void tc001() {
        Employee actual = employees.findById(yamada.getEmpNo()).orElseThrow();
        assertThat(actual).extracting("lastName", "firstName", "deptNo").containsExactly("山田", "陽翔", 110);
    }

    @Test void tc002() {
        assertThat(employees.findByLastNameContainingOrFirstNameContaining("田", "田"))
            .containsExactlyInAnyOrder(yamada, nakata);
    }

    @Test void tc003() {
        assertThat(employees.findByDeptNo(110)).containsExactlyInAnyOrder(yamada, suzuki);
    }

    @Test void tc024() {
        assertThat(yamada.getEmpNo()).isNotNull();
        assertThat(nakata.getEmpNo()).isGreaterThan(yamada.getEmpNo());
        assertThat(suzuki.getEmpNo()).isGreaterThan(nakata.getEmpNo());
    }
}
