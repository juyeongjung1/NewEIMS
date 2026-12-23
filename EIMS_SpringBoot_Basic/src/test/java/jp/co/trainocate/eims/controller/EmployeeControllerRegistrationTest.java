package jp.co.trainocate.eims.controller;

import static org.hamcrest.Matchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import jp.co.trainocate.eims.entity.Department;
import jp.co.trainocate.eims.entity.Employee;
import jp.co.trainocate.eims.form.EmployeeForm;
import jp.co.trainocate.eims.service.DepartmentService;
import jp.co.trainocate.eims.service.EmployeeService;

@WebMvcTest(EmployeeController.class)
@ActiveProfiles("test")
class EmployeeControllerRegistrationTest {

	@Autowired
	private MockMvc mockMvc;

	@MockitoBean
	private EmployeeService employeeService;

	@MockitoBean
	private DepartmentService departmentService;

	@Test
	@DisplayName("登録画面を表示する")
	void testShowInputPage() throws Exception {
		when(departmentService.findAll()).thenReturn(departments());

		mockMvc.perform(get("/input"))
				.andExpect(status().isOk())
				.andExpect(view().name("input"))
				.andExpect(model().attributeExists("departments"))
				.andExpect(model().attribute("departments", hasSize(3)))
				.andExpect(content().string(not(containsString(" required"))))
				.andExpect(content().string(containsString("value=\"\"")));
	}

	@Test
	@DisplayName("登録確認画面を表示する")
	void testInputConfirm() throws Exception {
		when(departmentService.findById(100)).thenReturn(new Department(100, "HR"));

		mockMvc.perform(post("/inputConfirm")
				.param("lastName", "Yamada")
				.param("firstName", "Taro")
				.param("lastKana", "Yamada")
				.param("firstKana", "Taro")
				.param("password", "password")
				.param("gender", "1")
				.param("deptNo", "100"))
				.andExpect(status().isOk())
				.andExpect(view().name("input_confirm"))
				.andExpect(model().attributeExists("department"))
				.andExpect(model().attribute("department", hasProperty("deptName", is("HR"))));
	}

	@Test
	@DisplayName("登録確認で必須エラーの場合は登録画面に戻る")
	void testInputConfirmRequiredError() throws Exception {
		when(departmentService.findAll()).thenReturn(departments());

		mockMvc.perform(post("/inputConfirm")
				.param("lastName", "")
				.param("firstName", "")
				.param("lastKana", "")
				.param("firstKana", "")
				.param("password", "")
				.param("gender", ""))
				.andExpect(status().isOk())
				.andExpect(view().name("input"))
				.andExpect(model().attributeExists("departments"))
				.andExpect(model().attributeHasFieldErrors(
						"employeeForm", "lastName", "firstName", "lastKana", "firstKana", "password", "gender", "deptNo"))
				.andExpect(content().string(containsString("氏は必須項目です")))
				.andExpect(content().string(containsString("名は必須項目です")))
				.andExpect(content().string(containsString("性別は必須項目です")))
				.andExpect(content().string(containsString("部署は必須項目です")));
	}

	@Test
	@DisplayName("登録確認で文字数エラーの場合は登録画面に戻る")
	void testInputConfirmSizeError() throws Exception {
		when(departmentService.findAll()).thenReturn(departments());

		mockMvc.perform(post("/inputConfirm")
				.param("lastName", "abcdefghijk")
				.param("firstName", "abcdefghijk")
				.param("lastKana", "abcdefghijklmnopqrstu")
				.param("firstKana", "abcdefghijklmnopqrstu")
				.param("password", "abc")
				.param("gender", "1")
				.param("deptNo", "100"))
				.andExpect(status().isOk())
				.andExpect(view().name("input"))
				.andExpect(model().attributeHasFieldErrors(
						"employeeForm", "lastName", "firstName", "lastKana", "firstKana", "password"))
				.andExpect(content().string(containsString("氏は10文字以内で入力してください")))
				.andExpect(content().string(containsString("名は10文字以内で入力してください")))
				.andExpect(content().string(containsString("パスワードは4文字以上16文字以内で入力してください")));
	}

	@Test
	@DisplayName("確認画面から「修正する」で登録画面へ戻る（入力値を保持）")
	void testBackToInputPage() throws Exception {
		when(departmentService.findAll()).thenReturn(departments());

		when(departmentService.findById(100)).thenReturn(new Department(100, "営業部"));
		MockHttpSession session = new MockHttpSession();
		var confirmation = mockMvc.perform(post("/inputConfirm").session(session)
				.param("lastName", "Yamada")
				.param("firstName", "Taro")
				.param("lastKana", "Yamada")
				.param("firstKana", "Taro")
				.param("password", "password")
				.param("gender", "1")
				.param("deptNo", "100"))
				.andExpect(view().name("input_confirm"))
				.andExpect(model().attributeExists("draftId"))
				.andExpect(content().string(containsString("method=\"get\"")))
				.andReturn();
		String draftId = (String) confirmation.getModelAndView().getModel().get("draftId");

		// 修正画面を再読み込みしても入力値を保持する。
		for (int i = 0; i < 2; i++) {
			mockMvc.perform(get("/input").session(session).param("draftId", draftId))
					.andExpect(model().attribute("employeeForm", hasProperty("password", nullValue())))
					.andExpect(status().isOk())
					.andExpect(view().name("input"))
					.andExpect(model().attributeExists("departments"))
					.andExpect(model().attribute("employeeForm", hasProperty("lastName", is("Yamada"))))
					.andExpect(model().attribute("employeeForm", hasProperty("deptNo", is(100))));
		}

		mockMvc.perform(post("/input")).andExpect(status().isMethodNotAllowed());
		mockMvc.perform(get("/inputConfirm")).andExpect(status().isMethodNotAllowed());
		mockMvc.perform(get("/saveEmployee")).andExpect(status().isMethodNotAllowed());
	}

	@Test
	@DisplayName("社員を登録する")
	void testSaveEmployee() throws Exception {
		Employee employee = new Employee();
		employee.setEmpNo(20001);
		when(employeeService.save(org.mockito.ArgumentMatchers.any(EmployeeForm.class))).thenReturn(employee);

		mockMvc.perform(post("/saveEmployee")
				.param("lastName", "Yamada")
				.param("firstName", "Taro")
				.param("lastKana", "Yamada")
				.param("firstKana", "Taro")
				.param("password", "password")
				.param("gender", "1")
				.param("deptNo", "100"))
				.andExpect(status().isOk())
				.andExpect(view().name("input_complete"))
				.andExpect(model().attributeExists("employee"))
				.andExpect(model().attribute("employee", hasProperty("empNo", is(20001))));
	}

	private List<Department> departments() {
		return List.of(
				new Department(100, "HR"),
				new Department(200, "Accounting"),
				new Department(300, "Sales"));
	}
}
